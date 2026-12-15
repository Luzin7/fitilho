import { useEffect, useRef, useState, type FormEvent } from "react";
import { todayLocalDate } from "@features/shelf/activity";
import { searchBooks } from "@engine";
import type { BookSearchResult, CoverThemeId } from "@shared/types/club";
import type { PersonalBook, ReadingStatus } from "@features/shelf/model";

type Options = {
  add: (book: PersonalBook, pitch?: string) => void;
  initialManual: boolean;
  existingBooks: PersonalBook[];
  showCurrentPage: boolean;
};

export function useAddBook({ add, initialManual, existingBooks, showCurrentPage }: Options) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<BookSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [manual, setManual] = useState(initialManual);
  const pagesInput = useRef<HTMLInputElement>(null);
  const [missingPages, setMissingPages] = useState(false);
  useEffect(() => {
    if (manual && missingPages) pagesInput.current?.focus();
  }, [manual, missingPages]);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [pages, setPages] = useState("");
  const [current, setCurrent] = useState("0");
  const [theme, setTheme] = useState<CoverThemeId>("risografia_terracota");
  const [error, setError] = useState("");
  const [pitch, setPitch] = useState("");
  const [status, setStatus] = useState<ReadingStatus>("reading");
  const [edition, setEdition] = useState("");
  const [started, setStarted] = useState("");
  const [finished, setFinished] = useState("");
  const existing = existingBooks.find(
    (book) =>
      book.title.trim().toLocaleLowerCase("pt-BR") ===
        title.trim().toLocaleLowerCase("pt-BR") &&
      book.author.trim().toLocaleLowerCase("pt-BR") ===
        author.trim().toLocaleLowerCase("pt-BR"),
  );
  useEffect(() => {
    let active = true;
    if (query.trim().length < 3) {
      setResults([]);
      setSearched(false);
      setLoading(false);
      setSearchError(false);
      return;
    }
    setSearchError(false);
    setLoading(true);
    const timer = window.setTimeout(() => {
      void searchBooks(query)
        .then((items) => {
          if (active) {
            setResults(items);
            setSearched(true);
            setLoading(false);
          }
        })
        .catch(() => {
          if (active) {
            setResults([]);
            setSearched(false);
            setSearchError(true);
            setLoading(false);
          }
        });
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);
  function choose(book: BookSearchResult) {
    setTitle(book.title);
    setAuthor(book.author);
    setPages(book.totalPages ? String(book.totalPages) : "");
    setEdition(book.publisher || "");
    setMissingPages(!book.totalPages);
    setError("");
    setSearchError(false);
    setManual(true);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const total = Number(pages);
    const progress = showCurrentPage
      ? status === "finished"
        ? total
        : status === "want_to_read"
          ? 0
          : Number(current)
      : 0;
    if (
      !title.trim() ||
      !author.trim() ||
      !Number.isSafeInteger(total) ||
      total < 1 ||
      total > 100000 ||
      !Number.isSafeInteger(progress) ||
      progress < 0 ||
      progress > total
    ) {
      setError("Confira título, autoria e páginas da edição.");
      return;
    }
    const today = todayLocalDate();
    add(
      {
        id: crypto.randomUUID(),
        title: title.trim(),
        author: author.trim(),
        editionLabel: edition.trim() || undefined,
        totalPages: total,
        currentPage: progress,
        theme,
        notes: [],
        createdAt: new Date().toISOString(),
        ...(showCurrentPage
          ? {
              status,
              ...(status !== "want_to_read"
                ? { startedAt: started || today }
                : {}),
              ...(status === "finished"
                ? { finishedAt: finished || today }
                : {}),
            }
          : {}),
      },
      pitch.trim(),
    );
  }
  return {
    query, setQuery, results, loading, searched, searchError, manual, setManual,
    pagesInput, missingPages, setMissingPages, title, setTitle, author, setAuthor,
    pages, setPages, current, setCurrent, theme, setTheme, error, pitch, setPitch,
    status, setStatus, edition, setEdition, started, setStarted, finished, setFinished,
    existing, choose, submit,
  };
}
