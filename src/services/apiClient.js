import { isPortableDemo } from "../utils/demoEnvironment.js";
export const apiConfig = {
  useMock:
    isPortableDemo ||
    import.meta.env?.MODE === "mock" ||
    import.meta.env?.VITE_USE_MOCK_API === "true",
  baseUrl: import.meta.env?.VITE_API_BASE_URL || "/api",
};
export const showDemoAccounts =
  apiConfig.useMock || import.meta.env?.VITE_DEMO_ACCOUNTS === "true";
export async function apiCall(path, method = "GET", body, mockAction) {
  if (apiConfig.useMock) {
    await new Promise((resolve) => setTimeout(resolve, 60));
    return mockAction();
  }
  let response;
  try {
    response = await fetch(apiConfig.baseUrl + path, {
      method,
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error("The studio server is unavailable. Please try again.");
  }
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw new Error("The studio server is unavailable. Please try again.");
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.message || "The request could not be completed.");
  return data;
}
