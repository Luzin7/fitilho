import { afterEach, expect, it, vi } from "vitest";
import { apiBaseUrl } from "@config/env";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("usa a URL configurada e preserva uma configuração vazia explícita", () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test/");
  expect(apiBaseUrl()).toBe("https://api.example.test");
  vi.stubEnv("VITE_API_BASE_URL", "");
  expect(apiBaseUrl()).toBe("");
});

it("usa a origem em produção e mantém modo local fora de produção", () => {
  vi.stubEnv("VITE_API_BASE_URL", undefined);
  vi.stubGlobal("location", { origin: "https://fitilho.example.test" });
  vi.stubEnv("PROD", false);
  expect(apiBaseUrl()).toBe("");
  vi.stubEnv("PROD", true);
  expect(apiBaseUrl()).toBe("https://fitilho.example.test");
});
