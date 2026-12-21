
"use client";

import { useEffect, useState } from "react";
import {
  BrainCircuit,
  LayoutDashboard,
  Files,
  Sparkles,
  Settings,
  LogOut,
  UserRound,
  FileText,
  CheckCircle2,
  Clock3,
  AlertCircle,
  FileUp,
  LoaderCircle,
  Menu,
  X,
  Trash2,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  apiRequest,
  apiFileRequest,
  loginRequest,
  setAuthTokens,
  getAuthTokens,
  logoutRequest,
} from "../lib/api";

interface Document {
  id: number;
  title: string;
  file: string;
  status: "processing" | "ready" | "failed";
  error_message: string;
  created_at: string;
}

interface AskResult {
  answer?: string;

  evidence_status?: "sufficient" | "partial" | "insufficient";

  supported_points?: string[];

  missing_information?: string[];

  sources?: Array<{
    document_id?: number;
    title?: string;
    chunk?: number;
    page_number?: number | null;
    score?: number;
    text?: string;
  }>;

  [key: string]: unknown;
}

export default function Home() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [refreshToken, setRefreshToken] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [documents, setDocuments] = useState<Document[]>([]);
  const [previewDocument, setPreviewDocument] = useState<Document | null>(null);
  const [previewContent, setPreviewContent] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [deletingDocumentId, setDeletingDocumentId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [documentSearch, setDocumentSearch] = useState("");
  const [documentStatusFilter, setDocumentStatusFilter] = useState<
    "all" | Document["status"]
  >("all");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<AskResult | null>(null);

  const [selectedDocumentIds, setSelectedDocumentIds] = useState<number[]>([]);

  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [documentTitle, setDocumentTitle] = useState("");

  async function loadDocuments() {
    try {
      const data = await apiRequest<Document[] | { results: Document[] }>(
        "/api/documents/",
        accessToken,
        {},
        refreshToken,
        (tokens) => {
          setAccessToken(tokens.access);
          setRefreshToken(tokens.refresh);
        }
      );

      setDocuments(Array.isArray(data) ? data : data.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load documents.");
    }
  }

  async function previewDocumentFile(doc: Document) {
    setPreviewDocument(doc);
    setPreviewContent("");
    setPreviewUrl("");
    setPreviewError("");
    setPreviewLoading(true);

    try {
      const response = await apiFileRequest(
        `/api/documents/${doc.id}/preview/`,
        accessToken,
        refreshToken,
        (tokens) => {
          setAccessToken(tokens.access);
          setRefreshToken(tokens.refresh);
        }
      );

      const extension = doc.file
        .split("?")[0]
        .split(".")
        .pop()
        ?.toLowerCase();

      if (extension === "pdf") {
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
      } else if (extension === "txt" || extension === "md") {
        const text = await response.text();
        setPreviewContent(text);
      } else {
        throw new Error("Preview is not supported for this file type.");
      }
    } catch (err) {
      setPreviewError(
        err instanceof Error ? err.message : "Could not preview document."
      );
    } finally {
      setPreviewLoading(false);
    }
  }

  async function deleteDocument(documentId: number) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this document? This action cannot be undone."
    );

    if (!confirmed) return;

    setDeletingDocumentId(documentId);
    setDeleteError("");

    try {
      await apiRequest<void>(
        `/api/documents/${documentId}/`,
        accessToken,
        {
          method: "DELETE",
        },
        refreshToken,
        (tokens) => {
          setAccessToken(tokens.access);
          setRefreshToken(tokens.refresh);
        }
      );

      setSelectedDocumentIds((previous) =>
        previous.filter((id) => id !== documentId)
      );

      await loadDocuments();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Could not delete document."
      );
    } finally {
      setDeletingDocumentId(null);
    }
  }

  async function login() {
    setLoading(true);
    setError("");

    try {
      const tokens = await loginRequest(username, password);

      // Synchronize central token storage.
      setAuthTokens(tokens);

      // Update React state.
      setAccessToken(tokens.access);
      setRefreshToken(tokens.refresh);
      setAuthenticated(true);
      setPassword("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Login failed. Please check your credentials."
      );
    } finally {
      setLoading(false);
    }
  }

  async function logout() {
    try {
      await logoutRequest((tokens) => {
        setAccessToken(tokens.access);
        setRefreshToken(tokens.refresh);
      });
    } catch (err) {
      console.error("Logout request failed:", err);
    } finally {
      // Clear central token storage.
      setAuthTokens(null);

      // Clear React authentication state.
      setAuthenticated(false);
      setAccessToken("");
      setRefreshToken("");
      setPassword("");
      setDocuments([]);
      setAnswer(null);
      setSelectedDocumentIds([]);
      setMobileMenuOpen(false);
    }
  }
  useEffect(() => {
    if (authenticated) {
      loadDocuments();
    }
  }, [authenticated]);

  useEffect(() => {
    if (authenticated) {
      loadDocuments();
    }
  }, [authenticated]);

  // Clean up temporary PDF preview URLs
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  async function uploadDocument() {
    if (!selectedFile || !documentTitle.trim()) {
      setError("Please enter a document title and select a file.");
      return;
    }

    setUploading(true);
    setError("");

    try {
      const formData = new FormData();
      formData.append("title", documentTitle);
      formData.append("file", selectedFile);

      await apiRequest<Document>(
        "/api/documents/",
        accessToken,
        {
          method: "POST",
          body: formData,
        },
        refreshToken,
        (tokens) => {
          setAccessToken(tokens.access);
          setRefreshToken(tokens.refresh);
        }
      );

      setSelectedFile(null);
      setDocumentTitle("");

      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  function toggleDocumentSelection(documentId: number) {
    setSelectedDocumentIds((previous) =>
      previous.includes(documentId)
        ? previous.filter((id) => id !== documentId)
        : [...previous, documentId]
    );
  }

  function selectAllDocuments() {
    const readyIds = documents
      .filter((doc) => doc.status === "ready")
      .map((doc) => doc.id);

    setSelectedDocumentIds(readyIds);
  }

  function clearDocumentSelection() {
    setSelectedDocumentIds([]);
  }

  async function askQuestion() {
    if (!question.trim()) return;

    setLoading(true);
    setError("");
    setAnswer(null);

    try {
      const result = await apiRequest<AskResult>(
        "/api/ask/",
        accessToken,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            question,
            top_k: 5,
            ...(selectedDocumentIds.length > 0
              ? { document_ids: selectedDocumentIds }
              : {}),
          }),
        },
        refreshToken,
        (tokens) => {
          setAccessToken(tokens.access);
          setRefreshToken(tokens.refresh);
        }
      );

      setAnswer(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Question failed.");
    } finally {
      setLoading(false);
    }
  }

  const readyDocuments = documents.filter(
    (doc) => doc.status === "ready"
  );

  const readyCount = readyDocuments.length;

  const processingCount = documents.filter(
    (doc) => doc.status === "processing"
  ).length;

  const failedCount = documents.filter(
    (doc) => doc.status === "failed"
  ).length;

  // Filter documents by title and status
  const filteredDocuments = documents.filter((doc) => {
    const matchesSearch = doc.title
      .toLowerCase()
      .includes(documentSearch.trim().toLowerCase());

    const matchesStatus =
      documentStatusFilter === "all" ||
      doc.status === documentStatusFilter;

    return matchesSearch && matchesStatus;
  });

  if (!authenticated) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-xl">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-2xl font-bold text-white">
              R
            </div>

            <h1 className="text-3xl font-bold text-white">ResearchAI</h1>

            <p className="mt-2 text-slate-400">
              Your AI-powered research workspace
            </p>
          </div>

          <div className="space-y-4">
            <input
              className="w-full rounded-lg border border-slate-700 bg-slate-800 p-3 text-white outline-none focus:border-blue-500"
              placeholder="Django username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />

            <input
              className="w-full rounded-lg border border-slate-700 bg-slate-800 p-3 text-white outline-none focus:border-blue-500"
              type="password"
              placeholder="Django password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {error && (
              <p className="text-sm text-red-400">{error}</p>
            )}

            <button
              onClick={login}
              disabled={loading || !username || !password}
              className="w-full rounded-lg bg-blue-600 p-3 font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
            >
              {loading ? "Connecting..." : "Connect to ResearchAI"}
            </button>
          </div>

          <p className="mt-6 text-center text-xs text-slate-500">
            Secure connection to your Django backend
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <div className="flex min-h-screen">
        {/* Mobile top navigation */}
        <div className="fixed left-0 right-0 top-0 z-30 flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-3 md:hidden">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-blue-600/20 p-2">
              <BrainCircuit className="h-6 w-6 text-blue-400" />
            </div>

            <div>
              <h1 className="font-bold text-white">ResearchAI</h1>
              <p className="text-xs text-slate-500">
                Knowledge Intelligence
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800"
          >
            <Menu size={22} />
          </button>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            {/* Backdrop */}
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute inset-0 h-full w-full bg-black/60"
            />

            {/* Drawer */}
            <aside className="relative flex h-full w-72 max-w-[85vw] flex-col border-r border-slate-800 bg-slate-900 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 p-5">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-blue-600/20 p-2">
                    <BrainCircuit className="h-7 w-7 text-blue-400" />
                  </div>

                  <div>
                    <h2 className="text-lg font-bold text-white">
                      ResearchAI
                    </h2>
                    <p className="text-xs text-slate-500">
                      Knowledge Intelligence
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X size={21} />
                </button>
              </div>

              <div className="flex-1 p-5">
                <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Workspace
                </p>

                <nav className="space-y-2">
                  <a
                    href="#overview"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 rounded-lg bg-blue-600/15 px-3 py-3 text-sm font-medium text-blue-400"
                  >
                    <LayoutDashboard size={19} />
                    Dashboard
                  </a>

                  <a
                    href="#documents"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm text-slate-300 transition hover:bg-slate-800 hover:text-white"
                  >
                    <Files size={19} />
                    Documents
                  </a>

                  <a
                    href="#research"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm text-slate-300 transition hover:bg-slate-800 hover:text-white"
                  >
                    <Sparkles size={19} />
                    AI Research
                  </a>
                </nav>

                <div className="my-6 border-t border-slate-800" />

                <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Preferences
                </p>

                <button
                  type="button"
                  disabled
                  className="flex w-full cursor-not-allowed items-center gap-3 rounded-lg px-3 py-3 text-sm text-slate-500"
                  title="Settings coming soon"
                >
                  <Settings size={19} />
                  Settings
                </button>
              </div>

              <div className="border-t border-slate-800 p-5">
                <div className="flex items-center gap-3 rounded-xl bg-slate-800/70 p-3">
                  <div className="rounded-full bg-slate-700 p-2">
                    <UserRound size={20} className="text-slate-300" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white">
                      {username}
                    </p>
                    <p className="text-xs text-slate-500">Signed in</p>
                  </div>
                </div>

                <button
                  onClick={logout}
                  className="mt-3 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-red-400 transition hover:bg-red-500/10 hover:text-red-300"
                >
                  <LogOut size={18} />
                  Sign out
                </button>
              </div>
            </aside>
          </div>
        )}


    {/* Sidebar */}
    <aside className="hidden w-64 shrink-0 border-r border-slate-800 bg-slate-900 md:flex md:flex-col">
      {/* Branding */}
      <div className="border-b border-slate-800 p-6">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-600/20 p-2">
            <BrainCircuit className="h-7 w-7 text-blue-400" />
          </div>

          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              ResearchAI
            </h1>
            <p className="text-xs text-slate-500">Knowledge Intelligence</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <div className="flex-1 p-5">
        <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Workspace
        </p>

        <nav className="space-y-2">
          <a
            href="#overview"
            className="flex items-center gap-3 rounded-lg bg-blue-600/15 px-3 py-3 text-sm font-medium text-blue-400"
          >
            <LayoutDashboard size={19} />
            Dashboard
          </a>

          <a
            href="#documents"
            className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <Files size={19} />
            Documents
          </a>

          <a
            href="#research"
            className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <Sparkles size={19} />
            AI Research
          </a>
        </nav>

        <div className="my-6 border-t border-slate-800" />

        <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Preferences
        </p>

        <button
          type="button"
          disabled
          className="flex w-full cursor-not-allowed items-center gap-3 rounded-lg px-3 py-3 text-sm text-slate-500"
          title="Settings coming soon"
        >
          <Settings size={19} />
          Settings
        </button>
      </div>

      {/* User profile */}
      <div className="border-t border-slate-800 p-5">
        <div className="flex items-center gap-3 rounded-xl bg-slate-800/70 p-3">
          <div className="rounded-full bg-slate-700 p-2">
            <UserRound size={20} className="text-slate-300" />
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{username}</p>
            <p className="text-xs text-slate-500">Signed in</p>
          </div>
        </div>

        <button
          onClick={logout}
          className="mt-3 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-red-400 transition hover:bg-red-500/10 hover:text-red-300"
        >
          <LogOut size={18} />
          Sign out
        </button>
      </div>
    </aside>


        {/* Main content */}
        <section className="min-w-0 flex-1 px-4 pb-6 pt-20 md:p-10">

          <header
            id="overview"
            className="mb-8 flex flex-wrap items-center justify-between gap-4"
          >
            <div>
              <p className="text-sm text-slate-400">
                Research workspace
              </p>

              <h2 className="mt-1 text-3xl font-bold">
                Dashboard
              </h2>

              <p className="mt-2 text-slate-400">
                Manage your knowledge and explore insights with AI.
              </p>
            </div>

            <button
              onClick={loadDocuments}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
            >
              ↻ Refresh documents
            </button>
          </header>

          {error && (
            <div className="mb-6 rounded-lg border border-red-900 bg-red-950/50 p-4 text-sm text-red-300">
              {error}

              <button
                onClick={() => setError("")}
                className="ml-3 underline"
              >
                Dismiss
              </button>
            </div>
          )}


          {/* Statistics */}
          <div className="mb-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {[
              {
                label: "Total documents",
                value: documents.length,
                icon: FileText,
                color: "text-blue-400",
                background: "bg-blue-500/10",
              },
              {
                label: "Ready documents",
                value: readyCount,
                icon: CheckCircle2,
                color: "text-emerald-400",
                background: "bg-emerald-500/10",
              },
              {
                label: "Processing",
                value: processingCount,
                icon: Clock3,
                color: "text-amber-400",
                background: "bg-amber-500/10",
              },
              {
                label: "Failed",
                value: failedCount,
                icon: AlertCircle,
                color: "text-red-400",
                background: "bg-red-500/10",
              },
            ].map((item) => {
              const Icon = item.icon;

              return (
                <div
                  key={item.label}
                  className="rounded-xl border border-slate-800 bg-slate-900 p-3 transition hover:border-slate-700 sm:p-5"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-slate-400">
                      {item.label}
                    </p>

                    <div className={`rounded-lg p-2 ${item.background}`}>
                      <Icon size={21} className={item.color} />
                    </div>
                  </div>

                  <p className="mt-4 text-3xl font-bold tracking-tight text-white">
                    {item.value}
                  </p>
                </div>
              );
            })}
          </div>



          {/* Document upload */}
          <div
            id="documents"
            className="mb-8 rounded-xl border border-slate-800 bg-slate-900 p-4 sm:p-6"
          >
            <div className="mb-6 flex items-center gap-3">
              <div className="rounded-xl bg-blue-500/10 p-3">
                <FileUp size={24} className="text-blue-400" />
              </div>

              <div>
                <h3 className="text-lg font-semibold text-white sm:text-xl">
                  Upload documents
                </h3>
                <p className="mt-1 text-sm text-slate-400">
                  Add research documents to your AI knowledge base.
                </p>
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              {/* Document title */}
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-300">
                  Document title
                </label>

                <input
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-white outline-none transition placeholder:text-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  placeholder="Enter document title"
                  value={documentTitle}
                  onChange={(e) => setDocumentTitle(e.target.value)}
                />
              </div>

              {/* File selection */}
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-300">
                  Select document
                </label>

                <input
                  className="w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-800 p-2.5 text-sm text-slate-300 file:mr-4 file:cursor-pointer file:rounded-md file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:font-medium file:text-white hover:file:bg-blue-500"
                  type="file"
                  accept=".pdf,.txt,.md"
                  onChange={(e) =>
                    setSelectedFile(e.target.files?.[0] || null)
                  }
                />
              </div>
            </div>

            {/* Selected file information */}
            {selectedFile && (
              <div className="mt-4 flex items-center gap-3 rounded-lg border border-blue-500/20 bg-blue-500/5 p-3">
                <FileUp size={20} className="shrink-0 text-blue-400" />

                <div className="min-w-0">
                  <p className="text-xs text-slate-400">Selected file</p>
                  <p className="truncate text-sm font-medium text-white">
                    {selectedFile.name}
                  </p>
                </div>
              </div>
            )}

            {/* Upload button */}
            <button
              onClick={uploadDocument}
              disabled={
                uploading ||
                !selectedFile ||
                !documentTitle.trim()
              }
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-3 font-medium text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
              {uploading ? (
                <>
                  <LoaderCircle size={18} className="animate-spin" />
                  Uploading and processing...
                </>
              ) : (
                <>
                  <FileUp size={18} />
                  Upload document
                </>
              )}
            </button>

            <p className="mt-4 text-xs text-slate-500">
              Supported formats: PDF, TXT, MD. Maximum file size: 10 MB.
            </p>
          </div>



          {/* Recent documents */}
          <div className="mb-8 rounded-xl border border-slate-800 bg-slate-900 p-4 sm:p-6">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-semibold text-white">
                  Your documents
                </h3>
                <p className="mt-1 text-sm text-slate-400">
                  Manage your uploaded research documents.
                </p>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={documentSearch}
                    onChange={(e) => setDocumentSearch(e.target.value)}
                    placeholder="Search documents by title..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />

                  <select
                    value={documentStatusFilter}
                    onChange={(e) =>
                      setDocumentStatusFilter(
                        e.target.value as "all" | Document["status"]
                      )
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="all">All statuses</option>
                    <option value="ready">Ready</option>
                    <option value="processing">Processing</option>
                    <option value="failed">Failed</option>
                  </select>
                </div>
              </div>

              <span className="rounded-full bg-slate-800 px-3 py-1 text-sm text-slate-300">
                {filteredDocuments.length} of {documents.length} documents
              </span>
            </div>

            {documents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-700 bg-slate-800/30 p-10 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-slate-800">
                  <FileText size={26} className="text-slate-400" />
                </div>

                <p className="font-medium text-white">No documents yet</p>

                <p className="mt-2 text-sm text-slate-400">
                  Upload your first research document to build your knowledge base.
                </p>
              </div>
            ) : filteredDocuments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-700 bg-slate-800/30 p-10 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-slate-800">
                  <FileText size={26} className="text-slate-400" />
                </div>

                <p className="font-medium text-white">No documents match your search</p>

                <p className="mt-2 text-sm text-slate-400">
                  Try adjusting your search or filter criteria.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredDocuments.map((doc) => {
                  const statusConfig = {
                    ready: {
                      label: "Ready",
                      icon: CheckCircle2,
                      style: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
                    },
                    processing: {
                      label: "Processing",
                      icon: Clock3,
                      style: "bg-amber-500/10 text-amber-400 border-amber-500/20",
                    },
                    failed: {
                      label: "Failed",
                      icon: AlertCircle,
                      style: "bg-red-500/10 text-red-400 border-red-500/20",
                    },
                  };

                  const status = statusConfig[doc.status];
                  const StatusIcon = status.icon;

                  return (
                    <div
                      key={doc.id}
                      className="flex flex-col items-start justify-between gap-3 rounded-xl border border-slate-800 bg-slate-800/30 p-3 transition hover:border-slate-700 hover:bg-slate-800/60 sm:flex-row sm:items-center sm:p-4"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-4">
                        <div className="shrink-0 rounded-lg bg-blue-500/10 p-2.5 sm:p-3">
                          <FileText size={22} className="text-blue-400" />
                        </div>

                        <div className="min-w-0">
                          <p className="truncate font-medium text-white">
                            {doc.title}
                          </p>

                          <p className="mt-1 text-xs text-slate-500">
                            Document #{doc.id} ·{" "}
                            {new Date(doc.created_at).toLocaleDateString()}
                          </p>

                          {doc.error_message && (
                            <p className="mt-2 text-xs text-red-400">
                              {doc.error_message}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex w-full shrink-0 flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end">
                        <span
                          className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${status.style}`}
                        >
                          <StatusIcon size={14} />
                          {status.label}
                        </span>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => previewDocumentFile(doc)}
                            disabled={doc.status !== "ready" || previewLoading}
                            className="inline-flex items-center gap-2 rounded-lg border border-blue-500/20 bg-blue-500/10 px-3 py-2 text-xs font-medium text-blue-400 transition hover:bg-blue-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                            title="Preview document"
                          >
                            <FileText size={14} />
                            Preview
                          </button>

                          <button
                            type="button"
                            onClick={() => deleteDocument(doc.id)}
                            disabled={deletingDocumentId === doc.id}
                            className="inline-flex items-center gap-2 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-400 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                            title="Delete document"
                          >
                            {deletingDocumentId === doc.id ? (
                              <LoaderCircle size={14} className="animate-spin" />
                            ) : (
                              <Trash2 size={14} />
                            )}
                            {deletingDocumentId === doc.id ? "Deleting..." : "Delete"}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Document preview viewer */}
          {previewDocument && (
            <div className="mb-8 overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
              {/* Preview header */}
              <div className="flex items-center justify-between gap-4 border-b border-slate-800 p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <FileText className="shrink-0 text-blue-400" size={22} />

                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-white">
                      {previewDocument.title}
                    </h3>
                    <p className="text-xs text-slate-400">
                      Document preview
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPreviewDocument(null);
                    setPreviewContent("");
                    setPreviewError("");
                    setPreviewUrl("");
                  }}
                  className="shrink-0 rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                  title="Close preview"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Preview content */}
              <div className="p-4">
                {previewLoading ? (
                  <div className="flex items-center justify-center gap-3 py-16 text-slate-400">
                    <LoaderCircle size={22} className="animate-spin" />
                    Loading document preview...
                  </div>
                ) : previewError ? (
                  <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-5 text-center text-sm text-red-400">
                    {previewError}
                  </div>
                ) : previewUrl ? (
                  <iframe
                    src={previewUrl}
                    title={`Preview of ${previewDocument.title}`}
                    className="h-175 w-full rounded-lg border border-slate-700 bg-white"
                  />
                ) : previewDocument.file.toLowerCase().split("?")[0].endsWith(".md") ? (
                  <div className="prose prose-invert prose-slate max-w-none overflow-x-auto rounded-lg bg-slate-800/40 p-5">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {previewContent}
                    </ReactMarkdown>
                  </div>
                ) : (
                  <pre className="max-h-175 overflow-auto whitespace-pre-wrap wrap-break-word rounded-lg bg-slate-800/40 p-5 text-sm leading-7 text-slate-200">
                    {previewContent}
                  </pre>
                )}
              </div>
            </div>
          )}



          {/* AI Research */}
          <div
            id="research"
            className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900"
          >
            {/* Research header */}
            <div className="border-b border-slate-800 bg-slate-900 p-4 sm:p-6">
              <div className="flex items-center gap-4">
                <div className="rounded-xl bg-blue-500/15 p-3">
                  <BrainCircuit size={28} className="text-blue-400" />
                </div>

                <div>
                  <h3 className="text-xl font-semibold text-white">
                    AI Research Assistant
                  </h3>

                  <p className="mt-1 text-sm text-slate-400">
                    Explore your documents and generate evidence-based answers
                    using AI-powered research.
                  </p>
                </div>
              </div>
            </div>

            {/* Research workspace */}
            <div className="space-y-6 p-4 sm:p-6">
              {/* Document selection */}
              <div className="rounded-xl border border-slate-700 bg-slate-800/40 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-blue-500/10 p-2">
                      <Files size={20} className="text-blue-400" />
                    </div>

                    <div>
                      <h4 className="font-semibold text-white">
                        Knowledge collection
                      </h4>

                      <p className="mt-1 text-xs text-slate-400">
                        {selectedDocumentIds.length === 0
                          ? "Searching all your documents"
                          : `Searching ${selectedDocumentIds.length} selected document(s)`}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={selectAllDocuments}
                      disabled={readyDocuments.length === 0}
                      className="rounded-lg border border-slate-600 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-blue-500 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Select all
                    </button>

                    <button
                      type="button"
                      onClick={clearDocumentSelection}
                      disabled={selectedDocumentIds.length === 0}
                      className="rounded-lg border border-slate-600 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <p className="mt-4 text-xs text-slate-400">
                  Choose specific documents or leave everything unchecked
                  to search your entire knowledge base.
                </p>

                {readyDocuments.length === 0 ? (
                  <div className="mt-4 flex items-center gap-2 rounded-lg border border-amber-800/50 bg-amber-950/20 p-3">
                    <AlertCircle size={17} className="shrink-0 text-amber-400" />

                    <p className="text-sm text-amber-300">
                      No ready documents available. Upload and process a
                      document first.
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {readyDocuments.map((doc) => (
                      <label
                        key={doc.id}
                        className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition ${
                          selectedDocumentIds.includes(doc.id)
                            ? "border-blue-500 bg-blue-500/10"
                            : "border-slate-700 bg-slate-900/50 hover:border-slate-500"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={selectedDocumentIds.includes(doc.id)}
                          onChange={() => toggleDocumentSelection(doc.id)}
                          className="h-4 w-4 accent-blue-500"
                        />

                        <FileText
                          size={18}
                          className="shrink-0 text-blue-400"
                        />

                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-slate-200">
                            {doc.title}
                          </span>

                          <span className="text-xs text-slate-500">
                            Document #{doc.id}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* Research question */}
              <div>
                <label
                  htmlFor="research-question"
                  className="mb-3 block text-sm font-semibold text-white"
                >
                  What would you like to research?
                </label>

                <textarea
                  id="research-question"
                  className="min-h-36 w-full resize-y rounded-xl border border-slate-700 bg-slate-800/70 p-4 text-sm leading-6 text-white outline-none transition placeholder:text-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  placeholder="Example: What are the main findings in my research documents? Compare the key findings and identify important risks."
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                />

                <p className="mt-2 text-xs text-slate-500">
                  Ask a question based on the content of your uploaded
                  documents.
                </p>
              </div>

              {/* Ask button */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  AI-generated answers are grounded in retrieved document
                  evidence.
                </p>

                <button
                  type="button"
                  onClick={askQuestion}
                  disabled={loading || !question.trim()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-950/30 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                >
                  {loading ? (
                    <>
                      <LoaderCircle size={18} className="animate-spin" />
                      Researching...
                    </>
                  ) : (
                    <>
                      <Sparkles size={18} />
                      Ask ResearchAI
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* AI response */}
            {answer && (
              <div className="border-t border-slate-800 p-6">
                {/* Evidence assessment */}
                {answer.evidence_status && (
                  <div
                    className={`mb-6 rounded-xl border p-4 sm:p-5 ${
                      answer.evidence_status === "sufficient"
                        ? "border-green-800 bg-green-950/30"
                        : answer.evidence_status === "partial"
                        ? "border-amber-800 bg-amber-950/30"
                        : "border-red-800 bg-red-950/30"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {answer.evidence_status === "sufficient" ? (
                        <CheckCircle2 size={20} className="text-green-400" />
                      ) : answer.evidence_status === "partial" ? (
                        <AlertCircle size={20} className="text-amber-400" />
                      ) : (
                        <AlertCircle size={20} className="text-red-400" />
                      )}

                      <h4 className="text-sm font-semibold text-white sm:text-base">
                        Evidence assessment:{" "}
                        {answer.evidence_status.toUpperCase()}
                      </h4>
                    </div>

                    <p className="mt-3 text-sm leading-6 text-slate-300">
                      {answer.evidence_status === "sufficient"
                        ? "Your documents contain evidence supporting the requested information."
                        : answer.evidence_status === "partial"
                        ? "Your documents support some parts of the question, but other information is missing."
                        : "Your documents do not contain sufficient evidence to answer this question."}
                    </p>

                    {answer.supported_points &&
                      answer.supported_points.length > 0 && (
                        <div className="mt-5">
                          <h5 className="text-sm font-semibold text-green-400">
                            Supported information
                          </h5>

                          <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-300">
                            {answer.supported_points.map((point, index) => (
                              <li key={index}>{point}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                    {answer.missing_information &&
                      answer.missing_information.length > 0 && (
                        <div className="mt-5">
                          <h5 className="text-sm font-semibold text-amber-400">
                            Missing information
                          </h5>

                          <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-300">
                            {answer.missing_information.map((item, index) => (
                              <li key={index}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                  </div>
                )}

                {/* AI answer */}
                <div className="mb-5 flex items-center gap-3">
                  <div className="rounded-lg bg-blue-500/10 p-2">
                    <BrainCircuit size={20} className="text-blue-400" />
                  </div>

                  <div>
                    <h4 className="text-sm font-semibold text-white sm:text-base">
                      AI Research Results
                    </h4>

                    <p className="text-xs text-slate-500">
                      Generated from your document evidence
                    </p>
                  </div>
                </div>

                {/* Markdown answer */}
                <div className="max-w-none wrap-break-word text-sm leading-7 sm:text-base">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      h1: ({ children }) => (
                        <h1 className="mb-3 mt-5 text-2xl font-bold text-white">
                          {children}
                        </h1>
                      ),
                      h2: ({ children }) => (
                        <h2 className="mb-2 mt-4 text-xl font-semibold text-white">
                          {children}
                        </h2>
                      ),
                      h3: ({ children }) => (
                        <h3 className="mb-2 mt-3 text-lg font-semibold text-white">
                          {children}
                        </h3>
                      ),
                      p: ({ children }) => (
                        <p className="mb-3 text-slate-200">{children}</p>
                      ),
                      strong: ({ children }) => (
                        <strong className="font-bold text-white">
                          {children}
                        </strong>
                      ),
                      ul: ({ children }) => (
                        <ul className="mb-3 list-disc space-y-1 pl-6 text-slate-200">
                          {children}
                        </ul>
                      ),
                      ol: ({ children }) => (
                        <ol className="mb-3 list-decimal space-y-1 pl-6 text-slate-200">
                          {children}
                        </ol>
                      ),
                      li: ({ children }) => <li>{children}</li>,
                      code: ({ children }) => (
                        <code className="rounded bg-slate-900 px-1 py-0.5 text-sm text-sky-300">
                          {children}
                        </code>
                      ),
                    }}
                  >
                    {(answer.answer || JSON.stringify(answer, null, 2))
                      .replaceAll("\\*", "*")
                      .replaceAll("\\_", "_")
                      .replaceAll("\\#", "#")
                      .replaceAll("\\`", "`")}
                  </ReactMarkdown>
                </div>

                {/* Sources */}
                {answer.sources && answer.sources.length > 0 && (
                  <div className="mt-8 border-t border-slate-700 pt-5">
                    <div className="mb-4 flex items-center gap-2">
                      <Files size={19} className="text-blue-400" />

                      <h5 className="text-base font-semibold text-white sm:text-lg">
                        Referenced sources ({answer.sources.length})
                      </h5>
                    </div>

                    <div className="space-y-3">
                      {answer.sources.map((source, index) => (
                        <div
                          key={`${source.document_id}-${source.chunk ?? index}`}
                          className="rounded-xl border border-slate-700 bg-slate-800/50 p-3 sm:p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold text-slate-200">
                              Source {index + 1}:{" "}
                              {source.title || "Untitled document"}
                            </p>

                            {source.score !== undefined && (
                              <span className="rounded-md bg-sky-500/10 px-2 py-1 text-xs text-sky-300">
                                Ranking score: {source.score.toFixed(4)}
                              </span>
                            )}
                          </div>

                          <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-400">
                            {source.page_number != null && (
                              <span>Page: {source.page_number}</span>
                            )}

                            {source.chunk !== undefined && (
                              <span>Chunk: {source.chunk}</span>
                            )}

                            {source.document_id !== undefined && (
                              <span>Document ID: {source.document_id}</span>
                            )}
                          </div>

                          {source.text && (
                            <details className="mt-4">
                              <summary className="cursor-pointer text-sm font-medium text-sky-400 transition hover:text-sky-300">
                                View source excerpt
                              </summary>

                              <p className="mt-3 whitespace-pre-wrap rounded-lg bg-slate-900/70 p-4 text-sm leading-6 text-slate-300">
                                {source.text}
                              </p>
                            </details>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <footer className="mt-10 border-t border-slate-800 pt-6 text-center text-xs text-slate-500">
            ResearchAI · Powered by Django, Gemini, OpenAI and RAG
          </footer>
        </section>
      </div>
    </main>
  );
}

