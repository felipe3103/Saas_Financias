const API_BASE_URL = import.meta.env.VITE_API_URL ?? "";

export async function apiRequest(path, { method = "GET", token, body } = {}) {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    const error = new Error(
      "Nao foi possivel carregar seus dados agora. Tente novamente em instantes."
    );

    error.kind = "network";
    throw error;
  }

  if (response.status === 204) {
    return null;
  }

  const contentType = response.headers.get("content-type") ?? "";
  const isJsonResponse =
    contentType.includes("application/json") || contentType.includes("+json");
  const payload = isJsonResponse
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const fallbackMessage = getFallbackMessage(response.status);
    const message =
      typeof payload === "string"
        ? payload.trim() || fallbackMessage
        : payload?.message ?? payload?.detail ?? payload?.title ?? fallbackMessage;

    const error = new Error(message);
    error.kind = "http";
    error.status = response.status;
    throw error;
  }

  return payload;
}

function getFallbackMessage(status) {
  if (status === 400) {
    return "Os dados enviados sao invalidos.";
  }

  if (status === 401) {
    return "Sua sessao nao e valida ou expirou.";
  }

  if (status === 403) {
    return "Voce nao tem permissao para executar esta acao.";
  }

  if (status === 404) {
    return "O recurso solicitado nao foi encontrado.";
  }

  if (status >= 500) {
    return "O servidor encontrou um problema ao processar sua solicitacao.";
  }

  return "A requisicao para a API falhou.";
}

export { API_BASE_URL };
