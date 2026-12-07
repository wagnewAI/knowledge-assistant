
"use client";

import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { apiRequest } from "../lib/api";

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
  const [authenticated, setAuthenticated] = useState(false);

  const [documents, setDocuments] = useState<Document[]>([]);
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
        username,
        password
      );

      setDocuments(Array.isArray(data) ? data : data.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load documents.");
    }
  }

  async function login() {
    setLoading(true);
    setError("");

    try {
      await apiRequest<{ status: string }>(
        "/api/health/",
        username,
        password
      );

      setAuthenticated(true);
    } catch {
      setError("Login failed. Check your Django username and password.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (authenticated) {
      loadDocuments();
    }
  }, [authenticated]);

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
        username,
        password,
        {
          method: "POST",
          body: formData,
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
        username,
        password,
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

        {/* Sidebar */}
        <aside className="hidden w-64 shrink-0 border-r border-slate-800 bg-slate-900 p-6 md:block">
          <h1 className="text-2xl font-bold text-blue-400">
            ResearchAI
          </h1>

          <p className="mt-2 text-xs text-slate-500">
            RESEARCH WORKSPACE
          </p>

          <nav className="mt-10 space-y-3">
            <a
              href="#overview"
              className="block rounded-lg bg-blue-600/20 p-3 text-blue-400"
            >
              <span>▦</span> Dashboard
            </a>

            <a
              href="#documents"
              className="block rounded-lg p-3 text-slate-300 hover:bg-slate-800"
            >
              <span>▤</span> Documents
            </a>

            <a
              href="#research"
              className="block rounded-lg p-3 text-slate-300 hover:bg-slate-800"
            >
              <span>✧</span> AI Research
            </a>
          </nav>

          <div className="mt-16 rounded-xl border border-slate-800 p-4">
            <p className="text-xs text-slate-500">SIGNED IN AS</p>

            <p className="mt-2 truncate font-medium">{username}</p>

            <button
              onClick={() => {
                setAuthenticated(false);
                setPassword("");
                setDocuments([]);
                setAnswer(null);
                setSelectedDocumentIds([]);
              }}
              className="mt-4 text-sm text-red-400 hover:text-red-300"
            >
              Sign out
            </button>
          </div>
        </aside>

        {/* Main content */}
        <section className="min-w-0 flex-1 p-5 md:p-10">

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
          <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Total documents", value: documents.length, icon: "▤" },
              { label: "Ready documents", value: readyCount, icon: "✓" },
              { label: "Processing", value: processingCount, icon: "◷" },
              { label: "Failed", value: failedCount, icon: "!" },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-slate-800 bg-slate-900 p-5"
              >
                <p className="text-sm text-slate-400">{item.label}</p>

                <div className="mt-3 flex items-center justify-between">
                  <span className="text-3xl font-bold">{item.value}</span>
                  <span className="text-2xl text-blue-400">{item.icon}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Document upload */}
          <div
            id="documents"
            className="mb-8 rounded-xl border border-slate-800 bg-slate-900 p-6"
          >
            <div className="mb-5">
              <h3 className="text-xl font-semibold">Upload documents</h3>

              <p className="mt-1 text-sm text-slate-400">
                Add research documents to your AI knowledge base.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <input
                className="rounded-lg border border-slate-700 bg-slate-800 p-3 text-white"
                placeholder="Document title"
                value={documentTitle}
                onChange={(e) => setDocumentTitle(e.target.value)}
              />

              <input
                className="rounded-lg border border-slate-700 bg-slate-800 p-3 text-sm text-slate-300"
                type="file"
                accept=".pdf,.txt,.md"
                onChange={(e) =>
                  setSelectedFile(e.target.files?.[0] || null)
                }
              />
            </div>

            {selectedFile && (
              <p className="mt-3 text-sm text-slate-400">
                Selected: {selectedFile.name}
              </p>
            )}

            <button
              onClick={uploadDocument}
              disabled={
                uploading ||
                !selectedFile ||
                !documentTitle.trim()
              }
              className="mt-5 rounded-lg bg-blue-600 px-6 py-3 font-medium hover:bg-blue-500 disabled:opacity-50"
            >
              {uploading ? "Uploading and processing..." : "+ Upload document"}
            </button>

            <p className="mt-3 text-xs text-slate-500">
              Supported formats: PDF, TXT, MD. Maximum size: 10 MB.
            </p>
          </div>

          {/* Recent documents */}
          <div className="mb-8 rounded-xl border border-slate-800 bg-slate-900 p-6">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-xl font-semibold">Your documents</h3>

              <span className="text-sm text-slate-400">
                {documents.length} total
              </span>
            </div>

            {documents.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-700 p-10 text-center">
                <p className="text-slate-300">No documents yet</p>

                <p className="mt-2 text-sm text-slate-500">
                  Upload your first research document to get started.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-800 p-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{doc.title}</p>

                      <p className="mt-1 text-xs text-slate-500">
                        Document #{doc.id} ·{" "}
                        {new Date(doc.created_at).toLocaleDateString()}
                      </p>

                      {doc.error_message && (
                        <p className="mt-1 text-xs text-red-400">
                          {doc.error_message}
                        </p>
                      )}
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        doc.status === "ready"
                          ? "bg-green-900/50 text-green-400"
                          : doc.status === "failed"
                          ? "bg-red-900/50 text-red-400"
                          : "bg-yellow-900/50 text-yellow-400"
                      }`}
                    >
                      {doc.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* AI Research */}
          <div
            id="research"
            className="rounded-xl border border-slate-800 bg-slate-900 p-6"
          >
            <h3 className="text-xl font-semibold">
              AI Research Assistant
            </h3>

            <p className="mt-2 text-sm text-slate-400">
              Ask questions about your uploaded research documents.
            </p>

            {/* Document selection */}
            <div className="mt-6 rounded-lg border border-slate-700 bg-slate-800/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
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

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={selectAllDocuments}
                    disabled={readyDocuments.length === 0}
                    className="rounded-md border border-slate-600 px-3 py-2 text-xs text-slate-300 hover:bg-slate-700 disabled:opacity-40"
                  >
                    Select all
                  </button>

                  <button
                    type="button"
                    onClick={clearDocumentSelection}
                    disabled={selectedDocumentIds.length === 0}
                    className="rounded-md border border-slate-600 px-3 py-2 text-xs text-slate-300 hover:bg-slate-700 disabled:opacity-40"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <p className="mt-3 text-xs text-slate-400">
                Leave all documents unchecked to search your entire knowledge base.
              </p>

              {readyDocuments.length === 0 ? (
                <p className="mt-4 text-sm text-yellow-400">
                  No ready documents available. Upload and process a document first.
                </p>
              ) : (
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {readyDocuments.map((doc) => (
                    <label
                      key={doc.id}
                      className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-700 p-3 transition hover:border-blue-500 hover:bg-slate-700/50"
                    >
                      <input
                        type="checkbox"
                        checked={selectedDocumentIds.includes(doc.id)}
                        onChange={() => toggleDocumentSelection(doc.id)}
                        className="h-4 w-4 accent-blue-500"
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
            <textarea
              className="mt-5 min-h-32 w-full rounded-lg border border-slate-700 bg-slate-800 p-4 text-white outline-none focus:border-blue-500"
              placeholder="Example: What are the main findings in my research documents?"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />

            <button
              onClick={askQuestion}
              disabled={loading || !question.trim()}
              className="mt-4 rounded-lg bg-blue-600 px-6 py-3 font-medium hover:bg-blue-500 disabled:opacity-50"
            >
              {loading ? "Researching..." : "✧ Ask ResearchAI"}
            </button>

            {/* AI response */}
            {answer && (
              <div className="mt-6 rounded-lg border border-slate-700 bg-slate-800 p-5">
                <h4 className="font-semibold text-blue-400">
                  AI Response
                </h4>

                {/* Markdown answer */}
                <div className="mt-3 max-w-none leading-7">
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
                  <div className="mt-6 border-t border-slate-700 pt-4">
                    <h5 className="text-lg font-semibold text-white">
                      Sources ({answer.sources.length})
                    </h5>

                    {answer.sources.map((source, index) => (
                      <div
                        key={`${source.document_id}-${source.chunk ?? index}`}
                        className="mt-4 rounded-lg border border-slate-700 bg-slate-800/50 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold text-slate-200">
                            Source {index + 1}:{" "}
                            {source.title || "Untitled document"}
                          </p>

                          {source.score !== undefined && (
                            <span className="text-xs text-sky-300">
                              Relevance: {(source.score * 100).toFixed(1)}%
                            </span>
                          )}
                        </div>

                        <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-400">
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
                          <details className="mt-3">
                            <summary className="cursor-pointer text-sm text-sky-400 hover:text-sky-300">
                              View source excerpt
                            </summary>

                            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-300">
                              {source.text}
                            </p>
                          </details>
                        )}
                      </div>
                    ))}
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

