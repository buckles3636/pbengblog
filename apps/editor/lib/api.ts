async function read(response: Response) {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

/** Calls an editor route and returns its JSON. Throws with the server's own message. */
export async function api<T = any>(
  url: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const json = { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  return read(await fetch(url, { method, signal, ...(body ? json : {}) }));
}

/** Stores an image or video and returns its address. */
export async function uploadMedia(file: File, signal?: AbortSignal): Promise<string> {
  const body = new FormData();
  body.append("file", file);
  return (await read(await fetch("/api/uploads", { method: "POST", body, signal }))).url;
}

export async function signOut() {
  await api("/api/auth/logout", "POST");
  window.location.assign("/login");
}
