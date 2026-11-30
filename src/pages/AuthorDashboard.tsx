import { useEffect, useState, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useNavigate } from '../hooks/useNavigate';
import { useTheme } from '../contexts/ThemeContext';
import {
  BookOpen, Users, DollarSign, ArrowLeft, Edit2,
  Upload, Check, Search, X, BarChart2, Download, ChevronDown, ChevronUp
} from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────

interface BookListing {
  id: string;
  title: string;
  author: string;
  cover_url: string | null;
  page_count: number;
  book_type: 'standard';
  description: string | null;
}

interface Question {
  id: string;
  question_text: string;
  correct_answer: string;
  wrong_answer_1: string;
  wrong_answer_2: string;
  wrong_answer_3: string;
}

interface ClaimableBook {
  id: string;
  title: string;
  author: string;
  cover_url: string | null;
  page_count: number;
}

type EditTab = 'details' | 'quiz';
type DashTab = 'books' | 'results';
type ResultTab = 'surveys' | 'beta' | 'sensitivity' | 'quick_tasks';
interface ResultRow { [key: string]: any; }
// ── Component ──────────────────────────────────────────────────────────────

export const AuthorDashboard = () => {
  const { isDark } = useTheme();
  const { navigateTo } = useNavigate();

  const bg           = isDark ? 'bg-[#0F1923]'                        : 'bg-[#FAF8F5]';
  const textPrimary  = isDark ? 'text-[#F5F0E8]'                      : 'text-[#1B2A4A]';
  const textMuted    = isDark ? 'text-[#F5F0E8]/60'                   : 'text-[#1B2A4A]/60';
  const cardBg       = isDark ? 'bg-[#1B2A4A]/40 border-[#D4A843]/20' : 'bg-white border-[#D4A843]/30';
  const divider      = isDark ? 'border-gray-800'                      : 'border-gray-200';
  const subColor     = isDark ? 'text-[#F5F0E8]/50'                   : 'text-[#1B2A4A]/50';
  const inputCls     = `w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 ${textPrimary} text-sm focus:outline-none focus:ring-2 focus:ring-[#D4A843]/40`;

  // ── State ────────────────────────────────────────────────────────────────

  const [userId,       setUserId]       = useState<string | null>(null);
  const [loading,      setLoading]      = useState(true);
  const [dashTab,      setDashTab]      = useState<DashTab>('books');

  const [books,        setBooks]        = useState<BookListing[]>([]);
  const [totalReaders, setTotalReaders] = useState(0);
  const [totalPaid,    setTotalPaid]    = useState(0);


  const [editingBook,    setEditingBook]    = useState<BookListing | null>(null);
  const [editTab,        setEditTab]        = useState<EditTab>('details');
  const [editForm,       setEditForm]       = useState({ title: '', author: '', description: '', page_count: 0 });
  const [questions,      setQuestions]      = useState<Question[]>([]);
  const [qLoading,       setQLoading]       = useState(false);
  const [coverFile,      setCoverFile]      = useState<File | null>(null);
  const [coverPreview,   setCoverPreview]   = useState<string | null>(null);
  const [uploading,      setUploading]      = useState(false);
  const [saving,         setSaving]         = useState(false);
  const [saveSuccess,    setSaveSuccess]    = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [showClaim,    setShowClaim]    = useState(false);
  const [claimSearch,  setClaimSearch]  = useState('');
  const [claimEmail,   setClaimEmail]   = useState('');
  const [claimResults, setClaimResults] = useState<ClaimableBook[]>([]);
  const [claimBusy,    setClaimBusy]    = useState(false);
  const [claiming,     setClaiming]     = useState<string | null>(null);
  const [claimSuccess, setClaimSuccess] = useState<string | null>(null);


  const [resultTab,     setResultTab]     = useState<ResultTab>('surveys');
  const [resultRows,    setResultRows]    = useState<ResultRow[]>([]);
  const [resultLoading, setResultLoading] = useState(false);
  const [expandedId,    setExpandedId]    = useState<string | null>(null);
  const [authorEmail,   setAuthorEmail]   = useState<string | null>(null);

  // ── Init ─────────────────────────────────────────────────────────────────

  useEffect(() => { boot(); }, []);
  useEffect(() => {
    if (dashTab === 'results' && authorEmail) loadResults(resultTab);
  }, [dashTab, resultTab, authorEmail]);

  async function boot() {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { navigateTo('/'); return; }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (profile?.role !== 'author' && profile?.role !== 'admin') {
      navigateTo('/');
      return;
    }

    setUserId(user.id);
    setAuthorEmail(user.email ?? null);

    await Promise.all([
      loadBooks(user.id),
    ]);

    setLoading(false);
  }

  // ── Results loaders ──────────────────────────────────────────────────────

  async function loadResults(tab: ResultTab) {
    if (!authorEmail) return;
    setResultLoading(true);
    setResultRows([]);
    setExpandedId(null);

    if (tab === 'surveys') {
      const { data: subs } = await supabase
        .from('author_survey_submissions')
        .select('id, book_title, survey_focus, package_label, status, created_at')
        .eq('email', authorEmail)
        .order('created_at', { ascending: false });
      const rows = await Promise.all((subs ?? []).map(async s => {
        const { data: resp } = await supabase
          .from('survey_responses')
          .select('id, answers, earned, created_at')
          .eq('survey_id', s.id)
          .order('created_at', { ascending: false });
        return { ...s, _responses: resp ?? [] };
      }));
      setResultRows(rows);

    } else if (tab === 'beta') {
      const { data: subs } = await supabase
        .from('beta_panels')
        .select('id, title, author_name, status, responses_count, max_responses, payout_per_response, created_at')
        .eq('author_id', userId)
        .order('created_at', { ascending: false });
      const rows = await Promise.all((subs ?? []).map(async s => {
        const { data: resp } = await supabase
          .from('beta_reader_responses')
          .select('id, responses, created_at')
          .eq('submission_id', s.id)
          .order('created_at', { ascending: false });
        return { ...s, _responses: resp ?? [] };
      }));
      setResultRows(rows);

    } else if (tab === 'sensitivity') {
      const { data: subs } = await supabase
        .from('author_sensitivity_submissions')
        .select('id, book_title, status, completions_count, readers, payout_per_response, created_at')
        .eq('email', authorEmail)
        .order('created_at', { ascending: false });
      const rows = await Promise.all((subs ?? []).map(async s => {
        const { data: resp } = await supabase
          .from('sensitivity_reader_responses')
          .select('id, selected_identities, responses, earned, created_at')
          .eq('submission_id', s.id)
          .order('created_at', { ascending: false });
        return { ...s, _responses: resp ?? [] };
      }));
      setResultRows(rows);

    } else if (tab === 'quick_tasks') {
      const { data: subs } = await supabase
        .from('author_quick_task_submissions')
        .select('id, book_title, task_type, task_content, package_label, status, payout_per_response, created_at')
        .eq('email', authorEmail)
        .order('created_at', { ascending: false });
      const rows = await Promise.all((subs ?? []).map(async s => {
        const { data: resp } = await supabase
          .from('quick_task_responses')
          .select('id, response, created_at')
          .eq('submission_id', s.id)
          .order('created_at', { ascending: false });
        return { ...s, _responses: resp ?? [] };
      }));
      setResultRows(rows);

    }

    setResultLoading(false);
  }

  function exportCSV(sub: ResultRow) {
    const responses: any[] = sub._responses ?? [];
    if (responses.length === 0) { alert('No responses to export yet.'); return; }
    const keys = Object.keys(responses[0]).filter(k => k !== 'id');
    const lines = [
      keys.join(','),
      ...responses.map(r => keys.map(k => {
        const v = r[k];
        const s = typeof v === 'object' ? JSON.stringify(v) : String(v ?? '');
        return `"${s.replace(/"/g, '""')}"`;
      }).join(','))
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(sub.book_title ?? 'results').replace(/[^a-z0-9]/gi, '_')}_${resultTab}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Data loaders ─────────────────────────────────────────────────────────

  async function loadBooks(uid: string) {
    const { data } = await supabase
      .from('books')
      .select('id,title,author,cover_url,page_count,book_type,description')
      .eq('author_id', uid)
      .order('created_at', { ascending: false });
    const list = data || [];
    setBooks(list);
    const bookIds = list.map((b) => b.id);
    if (bookIds.length > 0) {
      const { data: attempts } = await supabase
        .from('quiz_attempts')
        .select('passed, payout_amount')
        .in('book_id', bookIds);
      const att = attempts || [];
      setTotalReaders(att.length);
      setTotalPaid(att.reduce((s, a) => s + (a.payout_amount || 0), 0));
    } else {
      setTotalReaders(0);
      setTotalPaid(0);
    }
  }

  // ── Edit modal ────────────────────────────────────────────────────────────

  function openEdit(book: BookListing) {
    setEditingBook(book);
    setEditTab('details');
    setEditForm({ title: book.title, author: book.author, description: book.description || '', page_count: book.page_count });
    setCoverFile(null);
    setCoverPreview(null);
    setSaveSuccess(false);
    loadQuestions(book.id);
  }

  function closeEdit() {
    setEditingBook(null);
    setQuestions([]);
    setCoverFile(null);
    setCoverPreview(null);
  }

  async function loadQuestions(bookId: string) {
    setQLoading(true);
    const { data } = await supabase.from('questions').select('*').eq('book_id', bookId).order('created_at', { ascending: true });
    setQuestions(data || []);
    setQLoading(false);
  }

  function onCoverSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  }

  async function uploadCover(bookId: string): Promise<string | null> {
    if (!coverFile) return null;
    setUploading(true);
    const ext = coverFile.name.split('.').pop();
    const path = `covers/${bookId}.${ext}`;
    const { error } = await supabase.storage.from('book-covers').upload(path, coverFile, { upsert: true });
    setUploading(false);
    if (error) return null;
    const { data } = supabase.storage.from('book-covers').getPublicUrl(path);
    return data.publicUrl;
  }

  async function saveDetails() {
    if (!editingBook) return;
    setSaving(true);
    let cover_url = editingBook.cover_url;
    if (coverFile) {
      const up = await uploadCover(editingBook.id);
      if (up) cover_url = up;
    }
    await supabase.from('books').update({
      title: editForm.title,
      author: editForm.author,
      description: editForm.description,
      page_count: editForm.page_count,
      cover_url,
    }).eq('id', editingBook.id);
    setSaving(false);
    setSaveSuccess(true);
    if (userId) loadBooks(userId);
    setTimeout(() => setSaveSuccess(false), 3000);
  }

  function updateQ(i: number, field: keyof Question, val: string) {
    setQuestions((prev) => prev.map((q, idx) => idx === i ? { ...q, [field]: val } : q));
  }

  async function saveQuestions() {
    if (!editingBook) return;
    setSaving(true);
    await supabase.from('questions').upsert(
      questions.map((q) => ({ ...q, book_id: editingBook.id })),
      { onConflict: 'id' }
    );
    setSaving(false);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  }

  // ── Claim modal ───────────────────────────────────────────────────────────

  async function searchBooks() {
    setClaimBusy(true);
    const { data } = await supabase
      .from('books')
      .select('id,title,author,cover_url,page_count,author_id,submission_email')
      .ilike('title', `%${claimSearch}%`)
      .limit(10);
    setClaimResults(data || []);
    setClaimBusy(false);
  }

  async function claimBook(book: ClaimableBook) {
    if (!userId) return;
    const existing = (book as any).author_id;
    if (existing && existing !== userId) {
      alert('This book is already claimed by another author. Contact support if you believe this is an error.');
      return;
    }
    const submissionEmail = (book as any).submission_email;
    if (submissionEmail) {
      if (!claimEmail.trim()) {
        alert('Please enter the email used when this book was submitted.');
        return;
      }
      if (claimEmail.trim().toLowerCase() !== submissionEmail.toLowerCase()) {
        alert('The email you entered does not match the submission email for this book.');
        return;
      }
    }
    setClaiming(book.id);
    await supabase.from('books').update({ author_id: userId }).eq('id', book.id);
    setClaimSuccess(book.title);
    setClaimResults((prev) => prev.filter((b) => b.id !== book.id));
    setClaiming(null);
    loadBooks(userId);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  // ── Loading ───────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className={`min-h-screen ${bg} flex items-center justify-center`}>
        <div className="w-8 h-8 border-2 border-[#D4A843] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // ── Tabs config ───────────────────────────────────────────────────────────

  const tabs: { key: DashTab; label: string; icon: any }[] = [
    { key: 'books',        label: 'My Books',     icon: BookOpen      },
    { key: 'results',      label: 'Results',       icon: BarChart2     },
  ];

  const RESULT_TABS: { key: ResultTab; label: string }[] = [
    { key: 'surveys',      label: 'Surveys'      },
    { key: 'beta',         label: 'Beta Readers' },
    { key: 'sensitivity',  label: 'Sensitivity'  },
    { key: 'quick_tasks',  label: 'Quick Tasks'  },
  ];

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className={`min-h-screen ${bg}`}>

      {/* ── Header ── */}
      <div className={`border-b ${divider} px-4 py-4 mb-8`}>
        <div className="max-w-4xl mx-auto flex items-center gap-3">
          <button onClick={() => navigateTo('/')} className={`${subColor} hover:text-[#D4A843] transition-colors`}>
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className={`font-serif text-3xl ${textPrimary}`}>Author Dashboard</h1>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 pb-16">

        {/* ── Stats ── */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          {[
            { label: 'Books Listed',   value: books.length,              icon: BookOpen  },
            { label: 'Total Readers',  value: totalReaders,              icon: Users     },
            { label: 'Total Paid Out', value: `$${totalPaid.toFixed(2)}`, icon: DollarSign },
          ].map(({ label, value, icon: Icon }) => (
            <div key={label} className={`rounded-2xl border ${cardBg} p-4 flex items-center gap-3`}>
              <div className="w-9 h-9 rounded-full bg-[#D4A843]/10 flex items-center justify-center">
                <Icon size={16} className="text-[#D4A843]" />
              </div>
              <div>
                <p className={`text-xs ${textMuted}`}>{label}</p>
                <p className={`font-bold text-lg ${textPrimary}`}>{value}</p>
              </div>
            </div>
          ))}
        </div>

        {/* ── Tab bar ── */}
        <div className="flex gap-1 p-1 rounded-xl bg-[#e8e0d5]/50 dark:bg-[#1B2A4A]/40 mb-6">
          {tabs.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setDashTab(key)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-medium transition-all ${
                dashTab === key
                  ? 'bg-white dark:bg-[#1B2A4A] text-[#1B2A4A] dark:text-[#F5F0E8] shadow-sm'
                  : `${textMuted} hover:text-[#1B2A4A] dark:hover:text-[#F5F0E8]`
              }`}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>

        {/* ══════════════════════════════════════════════════════════════════
            BOOKS TAB
        ══════════════════════════════════════════════════════════════════ */}
        {dashTab === 'books' && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className={`font-semibold ${textPrimary}`}>My Books</h2>
              <button
                onClick={() => setShowClaim(true)}
                className="px-3 py-1.5 text-xs font-medium border border-[#D4A843] text-[#D4A843] rounded-lg hover:bg-[#D4A843]/10 transition"
              >
                + Claim a Book
              </button>
            </div>

            {books.length === 0 ? (
              <div className="text-center py-16">
                <BookOpen size={36} className="mx-auto text-[#D4A843]/30 mb-3" />
                <p className={`text-sm ${textMuted}`}>No books listed yet. Claim a book to get started.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {books.map((book) => (
                  <div key={book.id} className={`rounded-2xl border ${cardBg} p-4 flex gap-4`}>
                    <div className="w-14 h-20 rounded-lg overflow-hidden bg-[#D4A843]/10 shrink-0">
                      {book.cover_url
                        ? <img src={book.cover_url} alt={book.title} className="w-full h-full object-cover" />
                        : <div className="w-full h-full flex items-center justify-center"><BookOpen size={20} className="text-[#D4A843]/40" /></div>
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <div>
                          <h3 className={`font-semibold text-sm ${textPrimary} truncate`}>{book.title}</h3>
                          <p className={`text-xs ${textMuted}`}>{book.author}</p>
                        </div>
                        <span className="text-xs px-2 py-0.5 rounded-full shrink-0 bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400">
                          Standard
                        </span>
                      </div>
                      <div className={`flex gap-4 text-xs ${textMuted} mb-3`}>
                        <span>{book.page_count} pages</span>
                        <span>{book.total_completions || 0} readers</span>
                        <span>{book.pass_count || 0} passes</span>
                        <span>${(book.total_paid_out || 0).toFixed(2)} paid</span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => openEdit(book)}
                          className="flex items-center gap-1 px-2.5 py-1 text-xs border border-[#D4A843]/40 text-[#D4A843] rounded-lg hover:bg-[#D4A843]/10 transition"
                        >
                          <Edit2 size={11} /> Edit
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            RESULTS TAB
        ══════════════════════════════════════════════════════════════════ */}
        {dashTab === 'results' && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className={`font-semibold ${textPrimary}`}>Campaign Results</h2>
              <p className={`text-xs ${textMuted}`}>Data from your paid campaigns.</p>
            </div>

            {/* Result sub-tabs */}
            <div className="flex gap-1 flex-wrap mb-5">
              {RESULT_TABS.map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => setResultTab(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition ${
                    resultTab === key
                      ? 'bg-[#D4A843] text-[#1B2A4A]'
                      : isDark ? 'text-[#F5F0E8]/50 hover:text-[#F5F0E8]' : 'text-[#1B2A4A]/50 hover:text-[#1B2A4A]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {resultLoading ? (
              <div className="flex justify-center py-16">
                <div className="w-6 h-6 border-2 border-[#D4A843] border-t-transparent rounded-full animate-spin" />
              </div>
            ) : resultRows.length === 0 ? (
              <div className="text-center py-16">
                <BarChart2 size={36} className="mx-auto text-[#D4A843]/30 mb-3" />
                <p className={`text-sm ${textMuted}`}>No {RESULT_TABS.find(t => t.key === resultTab)?.label.toLowerCase()} submissions found.</p>
              </div>
            ) : (
              <div className="space-y-4">

                {/* ── DRILLDOWN STYLE: surveys, beta, sensitivity, quick_tasks ── */}
                {(['surveys', 'beta', 'sensitivity', 'quick_tasks'] as ResultTab[]).includes(resultTab) && resultRows.map(sub => (
                  <div key={sub.id} className={`rounded-2xl border ${cardBg} overflow-hidden`}>
                    <div className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className={`font-semibold text-sm ${textPrimary} truncate`}>
                            {sub.title ?? sub.book_title ?? '—'}
                          </h3>
                          <div className={`flex flex-wrap gap-x-4 gap-y-1 text-xs ${textMuted} mt-1`}>
                            {sub.survey_focus    && <span>Focus: {sub.survey_focus}</span>}
                            {sub.package_label   && <span>Package: {sub.package_label}</span>}
                            {sub.task_type    && <span>Type: {sub.task_type}</span>}
                            {sub.task_content && <span className="truncate max-w-xs">{sub.task_content}</span>}
                            {sub.payout_per_response != null && <span>${sub.payout_per_response}/response</span>}
                            {sub.responses_count != null && <span>{sub.responses_count}/{sub.max_responses} responses</span>}
                            {sub.completions_count != null && <span>{sub.completions_count}/{sub.readers} completions</span>}
                            <span className={`px-1.5 py-0.5 rounded-full ${
                              sub.status === 'active' || sub.status === 'approved'
                                ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'
                            }`}>{sub.status}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => exportCSV(sub)}
                            className="flex items-center gap-1 px-2.5 py-1 text-xs border border-[#D4A843]/40 text-[#D4A843] rounded-lg hover:bg-[#D4A843]/10 transition"
                          >
                            <Download size={11} /> CSV
                          </button>
                          <button
                            onClick={() => setExpandedId(expandedId === sub.id ? null : sub.id)}
                            className={`flex items-center gap-1 px-2.5 py-1 text-xs border rounded-lg transition ${
                              isDark ? 'border-white/10 text-white/60 hover:border-white/30' : 'border-black/10 text-black/50 hover:border-black/30'
                            }`}
                          >
                            {expandedId === sub.id ? <><ChevronUp size={11} /> Hide</> : <><ChevronDown size={11} /> {(sub._responses ?? []).length} responses</>}
                          </button>
                        </div>
                      </div>
                    </div>

                    {expandedId === sub.id && (
                      <div className={`border-t ${divider}`}>
                        {(sub._responses ?? []).length === 0 ? (
                          <p className={`text-sm ${textMuted} text-center py-6`}>No responses yet.</p>
                        ) : (
                          <div className="divide-y divide-gray-100 dark:divide-gray-700/50">
                            {(sub._responses as any[]).map((r, i) => (
                              <div key={r.id ?? i} className="p-4">
                                <div className={`flex justify-between text-xs ${textMuted} mb-2`}>
                                  <span>Response #{i + 1}</span>
                                  <span>{r.created_at ? new Date(r.created_at).toLocaleDateString() : ''}</span>
                                </div>
                                {r.answers && (
                                  <div className="space-y-2">
                                    {(Array.isArray(r.answers) ? r.answers : Object.entries(r.answers)).map((a: any, ai: number) => (
                                      <div key={ai} className={`text-xs p-2.5 rounded-lg ${isDark ? 'bg-white/5' : 'bg-gray-50'}`}>
                                        {typeof a === 'object' && a.question && (
                                          <p className={`font-medium ${textMuted} mb-1`}>{a.question}</p>
                                        )}
                                        <p className={textPrimary}>{typeof a === 'object' ? (a.answer ?? a[1] ?? JSON.stringify(a)) : String(a)}</p>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {r.responses && (
                                  <div className="space-y-2">
                                    {(Array.isArray(r.responses) ? r.responses : []).map((resp: any, ri: number) => (
                                      <div key={ri} className={`text-xs p-2.5 rounded-lg ${isDark ? 'bg-white/5' : 'bg-gray-50'}`}>
                                        {resp.question && <p className={`font-medium ${textMuted} mb-1`}>{resp.question}</p>}
                                        <p className={textPrimary}>{resp.answer ?? JSON.stringify(resp)}</p>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {r.selected_identities && (
                                  <div className={`text-xs ${textMuted} mb-2`}>
                                    Identities: {Array.isArray(r.selected_identities) ? r.selected_identities.join(', ') : r.selected_identities}
                                  </div>
                                )}
                                {r.response != null && (
                                  <p className={`text-xs p-2.5 rounded-lg ${isDark ? 'bg-white/5' : 'bg-gray-50'} ${textPrimary}`}>
                                    {typeof r.response === 'object' ? JSON.stringify(r.response) : String(r.response)}
                                  </p>
                                )}
                                {r.earned != null && (
                                  <p className="text-xs text-[#D4A843] mt-1">Earned: ${r.earned}</p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}

              </div>
            )}
          </div>
        )}

      </div>

      {/* ══════════════════════════════════════════════════════════════════
          EDIT MODAL
      ══════════════════════════════════════════════════════════════════ */}
      {editingBook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <div className={`w-full max-w-lg rounded-2xl border ${cardBg} overflow-hidden`}>
            <div className={`flex items-center justify-between px-5 py-4 border-b ${divider}`}>
              <h2 className={`font-semibold ${textPrimary}`}>Edit Book</h2>
              <button onClick={closeEdit} className={`${textMuted} hover:text-[#D4A843]`}><X size={18} /></button>
            </div>
            <div className={`flex border-b ${divider}`}>
              {(['details', 'quiz'] as EditTab[]).map((t) => (
                <button
                  key={t}
                  onClick={() => setEditTab(t)}
                  className={`flex-1 py-2.5 text-sm font-medium transition ${
                    editTab === t ? 'border-b-2 border-[#D4A843] text-[#D4A843]' : textMuted
                  }`}
                >
                  {t === 'details' ? 'Details' : 'Quiz Questions'}
                </button>
              ))}
            </div>
            <div className="p-5 max-h-[60vh] overflow-y-auto">
              {editTab === 'details' ? (
                <div className="space-y-4">
                  <div>
                    <label className={`block text-xs font-medium ${textMuted} mb-1`}>Cover Image</label>
                    <div className="flex items-center gap-3">
                      <div className="w-16 h-22 rounded-lg overflow-hidden bg-[#D4A843]/10">
                        {(coverPreview || editingBook.cover_url)
                          ? <img src={coverPreview || editingBook.cover_url!} alt="" className="w-full h-full object-cover" />
                          : <div className="w-full h-full flex items-center justify-center"><BookOpen size={20} className="text-[#D4A843]/40" /></div>
                        }
                      </div>
                      <button
                        onClick={() => fileRef.current?.click()}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#D4A843]/40 text-[#D4A843] rounded-lg hover:bg-[#D4A843]/10 transition"
                      >
                        <Upload size={12} /> {uploading ? 'Uploading...' : 'Upload'}
                      </button>
                      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onCoverSelect} />
                    </div>
                  </div>
                  {([
                    { label: 'Title',      key: 'title',      type: 'text'   },
                    { label: 'Author',     key: 'author',     type: 'text'   },
                    { label: 'Page Count', key: 'page_count', type: 'number' },
                  ] as const).map(({ label, key, type }) => (
                    <div key={key}>
                      <label className={`block text-xs font-medium ${textMuted} mb-1`}>{label}</label>
                      <input
                        type={type}
                        value={(editForm as any)[key]}
                        onChange={(e) => setEditForm((f) => ({ ...f, [key]: type === 'number' ? +e.target.value : e.target.value }))}
                        className={inputCls}
                      />
                    </div>
                  ))}
                  <div>
                    <label className={`block text-xs font-medium ${textMuted} mb-1`}>Description</label>
                    <textarea
                      rows={3}
                      value={editForm.description}
                      onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
                      className={`${inputCls} resize-none`}
                    />
                  </div>
                  <button
                    onClick={saveDetails}
                    disabled={saving}
                    className="w-full py-2 bg-[#D4A843] text-[#1B2A4A] rounded-lg text-sm font-semibold hover:bg-[#c49a3a] disabled:opacity-50 transition flex items-center justify-center gap-2"
                  >
                    {saving ? 'Saving...' : saveSuccess ? <><Check size={14} /> Saved!</> : 'Save Details'}
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  {qLoading ? (
                    <p className={`text-sm ${textMuted}`}>Loading questions...</p>
                  ) : questions.length === 0 ? (
                    <p className={`text-sm ${textMuted}`}>No questions found for this book.</p>
                  ) : (
                    questions.map((q, i) => (
                      <div key={q.id} className={`rounded-xl border ${isDark ? 'border-gray-700' : 'border-gray-200'} p-4`}>
                        <p className={`text-xs font-medium ${textMuted} mb-2`}>Question {i + 1}</p>
                        <input className={`${inputCls} mb-2`} placeholder="Question" value={q.question_text} onChange={(e) => updateQ(i, 'question_text', e.target.value)} />
                        <input className={`${inputCls} mb-2 border-green-400/50`} placeholder="Correct answer" value={q.correct_answer} onChange={(e) => updateQ(i, 'correct_answer', e.target.value)} />
                        {(['wrong_answer_1', 'wrong_answer_2', 'wrong_answer_3'] as const).map((field, wi) => (
                          <input key={field} className={`${inputCls} mb-2`} placeholder={`Wrong answer ${wi + 1}`} value={q[field]} onChange={(e) => updateQ(i, field, e.target.value)} />
                        ))}
                      </div>
                    ))
                  )}
                  {questions.length > 0 && (
                    <button
                      onClick={saveQuestions}
                      disabled={saving}
                      className="w-full py-2 bg-[#D4A843] text-[#1B2A4A] rounded-lg text-sm font-semibold hover:bg-[#c49a3a] disabled:opacity-50 transition flex items-center justify-center gap-2"
                    >
                      {saving ? 'Saving...' : saveSuccess ? <><Check size={14} /> Saved!</> : 'Save Questions'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          CLAIM MODAL
      ══════════════════════════════════════════════════════════════════ */}
      {showClaim && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <div className={`w-full max-w-md rounded-2xl border ${cardBg} overflow-hidden`}>
            <div className={`flex items-center justify-between px-5 py-4 border-b ${divider}`}>
              <h2 className={`font-semibold ${textPrimary}`}>Claim a Book</h2>
              <button
                onClick={() => { setShowClaim(false); setClaimResults([]); setClaimSearch(''); setClaimEmail(''); setClaimSuccess(null); }}
                className={`${textMuted} hover:text-[#D4A843]`}
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-5">
              {claimSuccess && (
                <div className="flex items-center gap-2 text-green-600 dark:text-green-400 text-sm mb-4">
                  <Check size={14} /> "{claimSuccess}" claimed successfully.
                </div>
              )}
              <div className="mb-3">
                <label className={`block text-xs font-semibold mb-1 ${textMuted}`}>
                  Email used when this book was submitted
                </label>
                <input
                  type="email"
                  value={claimEmail}
                  onChange={(e) => setClaimEmail(e.target.value)}
                  placeholder="your@email.com"
                  className={inputCls}
                />
              </div>
              <div className="flex gap-2 mb-4">
                <input
                  className={`${inputCls} flex-1`}
                  placeholder="Search by title..."
                  value={claimSearch}
                  onChange={(e) => setClaimSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && searchBooks()}
                />
                <button
                  onClick={searchBooks}
                  disabled={claimBusy}
                  className="px-3 py-2 bg-[#D4A843] text-[#1B2A4A] rounded-lg text-sm font-semibold hover:bg-[#c49a3a] disabled:opacity-50 transition"
                >
                  <Search size={14} />
                </button>
              </div>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {claimResults.length === 0 && !claimBusy && (
                  <p className={`text-sm ${textMuted} text-center py-4`}>Search for a book to claim it.</p>
                )}
                {claimResults.map((book) => (
                  <div key={book.id} className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${isDark ? 'border-gray-700' : 'border-gray-200'}`}>
                    <div>
                      <p className={`text-sm font-medium ${textPrimary}`}>{book.title}</p>
                      <p className={`text-xs ${textMuted}`}>{book.author} · {book.page_count} pages</p>
                    </div>
                    <button
                      onClick={() => claimBook(book)}
                      disabled={claiming === book.id}
                      className="px-3 py-1 text-xs bg-[#D4A843] text-[#1B2A4A] rounded-lg font-semibold hover:bg-[#c49a3a] disabled:opacity-50 transition"
                    >
                      {claiming === book.id ? 'Claiming...' : 'Claim'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
