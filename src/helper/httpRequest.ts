export enum HttpMethod {
	GET = "GET",
	POST = "POST",
	PUT = "PUT",
	PATCH = "PATCH",
	DELETE = "DELETE",
}

export type ApiResponse<T = unknown> = {
	status: number;
	data?: T;
};

export type ApiCallPayload = {
	method: HttpMethod;
	authToken?: string;
	endpoint: string;
	body?: Record<string, unknown>;
	query?: Record<string, string | number | boolean | unknown>;
	params?: Record<string, string | number>;
};

export async function httpRequest<T = unknown>(
	payload: ApiCallPayload,
): Promise<ApiResponse<T>> {
	const { method, authToken, body, query, params } = payload;
	let { endpoint } = payload;

	if (params) {
		for (const [key, value] of Object.entries(params)) {
			endpoint = endpoint.replace(`:${key}`, encodeURIComponent(String(value)));
		}
	}

	const url: URL = new URL(endpoint, process.env.API_BASE_URL);

	if (query) {
		for (const [key, value] of Object.entries(query)) {
			if (value !== undefined && value !== null) {
				url.searchParams.append(key, String(value));
			}
		}
	}

	const headers: Record<string, string> = {
		"Content-Type": "application/json",
	};

	if (authToken) {
		headers.Authorization = authToken.startsWith("Bearer ")
			? authToken
			: `Bearer ${authToken}`;
	}

	const fetchOptions: RequestInit = {
		method,
		headers,
	};

	if (body && method !== HttpMethod.GET) {
		fetchOptions.body = JSON.stringify(body);
	}

	const response: Response = await fetch(url.toString(), fetchOptions);

	// 7. Parse response body if available
	let data: T | undefined;
	const contentType: string | null = response.headers.get("content-type");

	if (contentType && contentType.includes("application/json")) {
		data = (await response.json()) as T;
	}

	return {
		status: response.status,
		data,
	};
}
