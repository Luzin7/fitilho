import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { Library } from "@features/shelf/Library";
import { emptyData } from "@features/shelf/model";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
it("apresenta uma saudação e uma única ação principal na estante vazia", () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://example.test");
  vi.stubGlobal("localStorage", { getItem: () => null });
  const html = renderToStaticMarkup(<Library data={{ ...emptyData, name: "Victor", books: [] }}
    session={null} sessionChecked connected={false} activeOwner={null}
    add={() => {}} open={() => {}} sample={() => {}} checkIn={async () => true}
    saveGoal={() => {}} openClubs={() => {}} finish={() => {}} />);
  expect(html).toContain("<h1>Olá, Victor.</h1>");
  expect(html).toContain("Qual livro abre hoje?</h2>");
  expect(html).toContain("Sua estante começa aqui.</p>");
  expect(html).toContain("Adicionar primeiro livro</button>");
  expect(html).toContain("Ver exemplo</button>");
  expect(html).not.toContain("Minha estante");
  expect(html).not.toContain("Seu espaço de leitura");
  expect(html).not.toContain("+ Novo livro");
});
