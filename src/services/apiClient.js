import { isPortableDemo } from "../utils/demoEnvironment.js";
export const apiConfig = {
  useMock: isPortableDemo || import.meta.env?.VITE_USE_MOCK_API !== "false",
  baseUrl: import.meta.env?.VITE_API_BASE_URL || "http://localhost:3000/api",
};
export async function apiCall(path, method = "GET", body, mockAction) {
  if (apiConfig.useMock) {
    await new Promise((resolve) => setTimeout(resolve, 60));
    return mockAction();
  }
  const response = await fetch(apiConfig.baseUrl + path, {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.message || "The request could not be completed.");
  return data;
}
