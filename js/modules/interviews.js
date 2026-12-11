/* InterviewLoop business module: JD-customized mock interview practice.
   Flow: paste JD → Gemini BYOK generates behavioral+technical questions → answer in text →
   Gemini BYOK grades by dimension → store with spaced repetition (Leitner) for weak answers.
   Factory module contract: MODULE = { id, title, order, init(ctx), render(el) }.
   ctx.db / ctx.gemini / ctx.settings / ctx.limit are attached by earlier factory modules.
   Manual-entry and AI limits are soft (localStorage, resettable by clearing storage).
   SRS uses a lightweight Leitner scheduler (intervals in days) — no external vendor. */
import { makeLimit } from './limit.js';

export const MODULE = {
  id: 'interviews',
  title: 'Practice',
  order: 70,
  async init(ctx) {
    const api = makeInterviews(ctx.config, ctx);
    ctx.interviews = api;
    return api;
  },
  render(el) { el.__api.render(el); }
};

export function makeInterviews(config, ctx) {
  const cfg = config || {};
  const manualLimit = makeLimit({ prefix: cfg.limitPrefix || 'interviewloop_manual_', max: cfg.manualMax || 10 });
  const aiLimit = (ctx && ctx.limit) || makeLimit({ prefix: 'interviewloop_ai_', max: 20 });
  let editingId = null;

  const QUESTIONS_PROMPT = 'You are a technical interviewer. Given a job description, generate 5 interview questions (a mix of behavioral and technical). Respond with JSON only: {"questions":[{"type":"behavioral|technical","question":"..."}]}. Do not invent beyond the job description. JSON only.';
  const GRADE_PROMPT = 'You are an interview assessor. Given a question and an answer, grade clarity, structure, relevance and depth (each 1-5). Respond with JSON only: {"score":number,"feedback":string,"strengths":string[],"improvements":string[]}. Score is the average of the four dimensions. JSON only.';
  const MOCK_QUESTIONS = { questions: [
    { type: 'behavioral', question: 'Tell me about a time you had to meet a tight deadline. How did you handle it?' },
    { type: 'technical', question: 'How would you optimize a slow API endpoint?' },
    { type: 'behavioral', question: 'Describe a conflict with a teammate and how you resolved it.' },
    { type: 'technical', question: 'Explain the difference between a function and a closure.' },
    { type: 'technical', question: 'How do you ensure your code is testable?' }
  ] };
  const MOCK_GRADE = { score: 4, feedback: 'Clear structure with a concrete example. Expand on the outcome to strengthen the answer.', strengths: ['Clear structure', 'Relevant example'], improvements: ['Quantify the outcome'] };

  const INTERVALS = [0, 1, 3, 7, 15, 30]; // days by level
  const RATINGS = ['Again', 'Hard', 'Good', 'Easy'];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function nowIso() { return new Date().toISOString(); }
  function today() { return new Date().toISOString().slice(0, 10); }
  function n(v) { const x = Number(v); return isFinite(x) ? x : 0; }

  function newSrs() {
    return { level: 0, due: today(), lapses: 0, reps: 0 };
  }
  function gradeSrs(card, rating) {
    const l = card.level || 0;
    let level;
    if (rating === 0) { level = 0; card.lapses = (card.lapses || 0) + 1; }
    else if (rating === 1) level = Math.max(0, l - 1);
    else if (rating === 2) level = Math.min(5, l + 1);
    else level = Math.min(5, l + 2);
    const days = INTERVALS[level] || 0;
    const due = new Date(); due.setDate(due.getDate() + days);
    return { level, due: due.toISOString().slice(0, 10), reps: (card.reps || 0) + 1 };
  }
  function isDue(card) { return new Date(card.due).getTime() <= Date.now(); }

  async function list() {
    const rows = await ctx.db.getAll('questions');
    return rows.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async function add(rec) {
    if (!ctx.pro.isPro() && !manualLimit.canUse()) {
      return { ok: false, error: 'Manual-entry limit reached for this month (up to ' + manualLimit.max + '). Pro removes the limit.' };
    }
    rec = Object.assign({ source: 'manual', score: null, feedback: '', srs: newSrs() }, rec);
    rec.due = rec.srs.due;
    const id = await ctx.db.add('questions', rec);
    manualLimit.recordUsage();
    return { ok: true, id };
  }

  async function update(id, changes) { changes.updatedAt = nowIso(); return ctx.db.update('questions', id, changes); }
  async function remove(id) { return ctx.db.remove('questions', id); }

  async function generateQuestions(jdText, opts) {
    opts = opts || {};
    if (!ctx.pro.isPro() && !aiLimit.canUse()) {
      return { ok: false, error: 'AI generation limit reached for this month (up to ' + aiLimit.max + '). Pro removes the limit.' };
    }
    if (opts.mock) {
      const out = MOCK_QUESTIONS.questions.map((q) => Object.assign({ source: 'ai', srs: newSrs(), due: today() }, q));
      aiLimit.recordUsage();
      return { ok: true, data: { questions: out } };
    }
    const key = (ctx.settings && ctx.settings.getKey()) || '';
    const input = QUESTIONS_PROMPT + '\n\nJob description:\n' + jdText;
    const r = await ctx.gemini.extract(input, { apiKey: key, provider: 'gemini' });
    if (!r.ok) return r;
    const qs = (r.data && r.data.questions) || [];
    if (!Array.isArray(qs) || !qs.length) return { ok: false, error: 'Generation did not return valid questions. Check input quality and try again.' };
    aiLimit.recordUsage();
    const out = qs.map((q) => Object.assign({ source: 'ai', srs: newSrs(), due: today(), type: q.type || 'behavioral', question: q.question || '' })).filter((q) => q.question);
    return { ok: true, data: { questions: out } };
  }

  async function gradeAnswer(rec, answer, opts) {
    opts = opts || {};
    if (!ctx.pro.isPro() && !aiLimit.canUse()) {
      return { ok: false, error: 'AI generation limit reached for this month (up to ' + aiLimit.max + '). Pro removes the limit.' };
    }
    if (opts.mock) { aiLimit.recordUsage(); return { ok: true, data: MOCK_GRADE }; }
    const key = (ctx.settings && ctx.settings.getKey()) || '';
    const input = GRADE_PROMPT + '\n\nQ: ' + (rec.question || '') + '\nA: ' + answer;
    const r = await ctx.gemini.extract(input, { apiKey: key, provider: 'gemini' });
    if (!r.ok) return r;
    const d = r.data || {};
    if (d.score == null) return { ok: false, error: 'Grading did not return a score. Try again.' };
    aiLimit.recordUsage();
    return { ok: true, data: d };
  }

  async function testKey() {
    return (ctx.settings && ctx.settings.getKey())
      ? ctx.gemini.testConnection(ctx.settings.getKey())
      : { ok: false, message: 'No key. Add your Gemini key in Settings.' };
  }

  function render(el) {
    el.innerHTML =
      '<div class="panel narrow">' +
        '<h2>Mock interview practice</h2>' +
        '<div class="row between"><p class="muted small" data-x="limits"></p>' +
        '<button class="ghost" data-x="upgrade">Upgrade to Pro ($19)</button></div>' +
      '</div>' +
      '<div class="panel narrow add-form">' +
        '<h3>Generate from a job description</h3>' +
        '<label><span>Paste JD / role description</span><textarea data-x="jd" rows="5" placeholder="Paste the job description here..."></textarea></label>' +
        '<label><span>Role (optional)</span><input data-x="role" placeholder="Frontend Developer" /></label>' +
        '<div class="row"><button class="primary" data-x="gen">Generate 5 questions</button>' +
        '<button class="ghost" data-x="test">Test key</button>' +
        '<label class="inline"><input data-x="mock" type="checkbox" /> Mock (offline test)</label></div>' +
        '<p class="muted small" data-x="genStatus">Bring your own key (Settings). Requests go directly to Gemini; we are not in the middle.</p>' +
      '</div>' +
      '<div class="panel narrow add-form">' +
        '<h3 data-x="formTitle">Add question manually</h3>' +
        '<div class="grid2">' +
          '<label><span>Type</span><select data-x="type"><option value="behavioral">Behavioral</option><option value="technical">Technical</option></select></label>' +
          '<label><span>Role</span><input data-x="qRole" placeholder="Frontend Developer" /></label>' +
        '</div>' +
        '<label><span>Question</span><textarea data-x="question" rows="2" placeholder="Tell me about..."></textarea></label>' +
        '<div class="row"><button class="primary" data-x="save">Save question</button>' +
        '<button class="ghost" data-x="cancel" hidden>Cancel edit</button></div>' +
        '<p class="muted small" data-x="formNote"></p>' +
      '</div>' +
      '<div class="panel narrow add-form" data-x="practiceBox" hidden>' +
        '<h3 data-x="practiceTitle">Practice</h3>' +
        '<p class="muted small" data-x="practiceQuestion"></p>' +
        '<label><span>Your answer</span><textarea data-x="answer" rows="4" placeholder="Type your answer..."></textarea></label>' +
        '<div class="row"><button class="primary" data-x="grade">Grade answer</button>' +
        '<button class="ghost" data-x="closePractice">Close</button>' +
        '<label class="inline"><input data-x="pmock" type="checkbox" /> Mock</label></div>' +
        '<div class="panel" data-x="gradeResult" hidden>' +
          '<div class="row"><span class="muted small">Score</span><strong data-x="score"></strong></div>' +
          '<p class="small" data-x="feedback"></p>' +
          '<p class="small" data-x="strengths"></p>' +
          '<p class="small" data-x="improvements"></p>' +
          '<label><span>How well did you answer?</span><select data-x="rating"><option value="0">Again — needs work</option><option value="1">Hard</option><option value="2">Good</option><option value="3">Easy</option></select></label>' +
          '<button class="primary" data-x="saveGrade">Save score & schedule review</button>' +
        '</div>' +
      '</div>' +
      '<div class="panel narrow">' +
        '<h3>Question bank <span class="muted small">(due today shown first)</span></h3>' +
        '<div data-x="list"></div>' +
      '</div>';

    const q = (x) => el.querySelector('[data-x="' + x + '"]');
    const upgradeBtn = el.querySelector('[data-x="upgrade"]');
    if (upgradeBtn) upgradeBtn.addEventListener('click', () => ctx.pro && ctx.pro.openCheckout());
    const renderLimits = () => {
      q('limits').textContent = 'Free limits this month — manual: ' + manualLimit.remaining() + '/' + manualLimit.max +
        ' · AI: ' + aiLimit.remaining() + '/' + aiLimit.max + '.';
    };
    const clearForm = () => {
      q('type').value = 'behavioral'; q('qRole').value = ''; q('question').value = '';
      q('formTitle').textContent = 'Add question manually'; q('cancel').hidden = true; q('formNote').textContent = ''; editingId = null;
    };
    const fillForm = (r) => {
      q('type').value = r.type || 'behavioral'; q('qRole').value = r.role || ''; q('question').value = r.question || '';
    };
    const save = async () => {
      const rec = { type: q('type').value, role: q('qRole').value.trim(), question: q('question').value.trim() };
      if (!rec.question) { q('formNote').textContent = 'Enter a question.'; return; }
      if (editingId != null) { await update(editingId, rec); q('formNote').textContent = 'Updated.'; }
      else {
        const r = await add(rec);
        if (!r.ok) { q('formNote').textContent = r.error; return; }
        q('formNote').textContent = 'Saved.';
      }
      clearForm(); renderLimits(); renderList();
    };
    const closePractice = () => { q('practiceBox').hidden = true; q('gradeResult').hidden = true; practiceId = null; };
    let practiceId = null;
    const renderList = async () => {
      const rows = await list();
      const due = rows.filter(isDue);
      const rest = rows.filter((r) => !isDue(r));
      const ordered = due.concat(rest);
      const box = q('list');
      if (!rows.length) { box.innerHTML = '<p class="empty">No questions yet. Generate from a JD or add manually.</p>'; return; }
      box.innerHTML = '<div class="table-wrap"><table class="mini"><thead><tr>' +
        '<th>Type</th><th>Question</th><th>Score</th><th>Next review</th><th></th></tr></thead><tbody>' +
        ordered.map((r) => '<tr><td>' + esc(r.type) + '</td><td>' + esc(String(r.question || '').slice(0, 60)) + '</td><td>' +
          (r.score != null ? r.score + '/5' : '—') + '</td><td>' + esc(r.due || '') + '</td>' +
          '<td><button class="btn-inline" data-practice="' + r.id + '">Practice</button>' +
          '<button class="btn-inline" data-edit="' + r.id + '">Edit</button>' +
          '<button class="btn-inline danger" data-del="' + r.id + '">Delete</button></td></tr>').join('') +
        '</tbody></table></div>';
      box.querySelectorAll('[data-practice]').forEach((b) => b.addEventListener('click', async () => {
        const r = await ctx.db.get('questions', Number(b.dataset.practice));
        if (!r) return;
        practiceId = Number(b.dataset.practice);
        q('practiceBox').hidden = false; q('gradeResult').hidden = true;
        q('practiceTitle').textContent = 'Practice — ' + (r.type || '') + ' (' + (r.role || 'general') + ')';
        q('practiceQuestion').textContent = r.question || '';
        q('answer').value = ''; q('answer').placeholder = 'Type your answer...';
        el.scrollIntoView({ behavior: 'smooth' });
      }));
      box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', async () => {
        const r = await ctx.db.get('questions', Number(b.dataset.edit));
        if (!r) return;
        editingId = Number(b.dataset.edit); fillForm(r);
        q('formTitle').textContent = 'Edit question #' + r.id; q('cancel').hidden = false;
        el.scrollIntoView({ behavior: 'smooth' });
      }));
      box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        if (!confirm('Delete this question?')) return;
        await remove(Number(b.dataset.del)); renderList();
      }));
    };

    q('gen').addEventListener('click', async () => {
      const jd = q('jd').value.trim();
      if (!jd) { q('genStatus').textContent = 'Paste a job description first.'; return; }
      const mock = q('mock').checked;
      q('genStatus').textContent = mock ? 'Generating (mock)...' : 'Generating…';
      const r = await generateQuestions(jd, { mock });
      if (!r.ok) { q('genStatus').textContent = r.error; return; }
      let saved = 0;
      for (const item of r.data.questions) {
        const rec = { source: 'ai', role: q('role').value.trim(), type: item.type, question: item.question, srs: { level: 0, due: today(), lapses: 0, reps: 0 }, due: today(), createdAt: nowIso() };
        await ctx.db.add('questions', rec);
        saved += 1;
      }
      q('genStatus').textContent = 'Generated and saved ' + saved + ' question(s). Review and practice them below.';
      renderLimits(); renderList();
    });
    q('test').addEventListener('click', async () => {
      q('genStatus').textContent = 'Testing…';
      const r = await testKey();
      q('genStatus').textContent = r.message;
    });
    q('save').addEventListener('click', save);
    q('cancel').addEventListener('click', () => { clearForm(); });
    q('closePractice').addEventListener('click', closePractice);
    q('grade').addEventListener('click', async () => {
      const answer = q('answer').value.trim();
      if (!answer) { q('answer').placeholder = 'Type your answer first.'; return; }
      const rec = await ctx.db.get('questions', practiceId);
      if (!rec) return;
      const mock = q('pmock').checked;
      q('gradeResult').hidden = true;
      const r = await gradeAnswer(rec, answer, { mock });
      if (!r.ok) { q('answer').placeholder = r.error; return; }
      q('score').textContent = r.data.score + '/5';
      q('feedback').textContent = r.data.feedback || '';
      q('strengths').textContent = r.data.strengths && r.data.strengths.length ? 'Strengths: ' + r.data.strengths.join('; ') : '';
      q('improvements').textContent = r.data.improvements && r.data.improvements.length ? 'Improve: ' + r.data.improvements.join('; ') : '';
      q('gradeResult').hidden = false;
      renderLimits();
    });
    q('saveGrade').addEventListener('click', async () => {
      const rec = await ctx.db.get('questions', practiceId);
      if (!rec) return;
      const rating = Number(q('rating').value);
      const srs = gradeSrs(rec.srs || newSrs(), rating);
      await update(practiceId, { answer: q('answer').value.trim(), score: n(q('score').textContent.split('/')[0]), feedback: q('feedback').textContent, srs, due: srs.due });
      q('gradeResult').hidden = true; q('practiceBox').hidden = true; practiceId = null;
      renderLimits(); renderList();
    });
    renderLimits();
    renderList();
  }

  return { list, add, update, remove, generateQuestions, gradeAnswer, testKey, render, srs: { gradeSrs, isDue, newSrs } };
}
