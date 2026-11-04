import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiResponse, HttpMethod, httpRequest } from "./httpRequest.js";

describe("httpRequest", () => {
	const BASE_URL: string = "https://api.example.com";

	beforeEach(() => {
		process.env.API_BASE_URL = BASE_URL;
		vi.stubGlobal("fetch", vi.fn());
		vi.spyOn(console, "error").mockImplementation(() => {});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe("URL & Query Parameter Handling", () => {
		it("should construct full URL using base URL and endpoint", async () => {
			const mockFetch: ReturnType<typeof vi.fn> = vi
				.mocked(fetch)
				.mockResolvedValue(
					new Response(JSON.stringify({ success: true }), { status: 200 }),
				);

			await httpRequest({
				method: HttpMethod.GET,
				endpoint: "/users",
			});

			expect(mockFetch).toHaveBeenCalledWith(
				"https://api.example.com/users",
				expect.any(Object),
			);
		});

		it("should replace route path params in the endpoint", async () => {
			const mockFetch: ReturnType<typeof vi.fn> = vi
				.mocked(fetch)
				.mockResolvedValue(new Response(null, { status: 200 }));

			await httpRequest({
				method: HttpMethod.GET,
				endpoint: "/users/:userId/posts/:postId",
				params: { userId: 123, postId: "abc-456" },
			});

			expect(mockFetch).toHaveBeenCalledWith(
				"https://api.example.com/users/123/posts/abc-456",
				expect.any(Object),
			);
		});

		it("should append query parameters while skipping undefined and null values", async () => {
			const mockFetch: ReturnType<typeof vi.fn> = vi
				.mocked(fetch)
				.mockResolvedValue(new Response(null, { status: 200 }));

			await httpRequest({
				method: HttpMethod.GET,
				endpoint: "/search",
				query: {
					q: "vitest",
					page: 1,
					active: true,
					ignoredNull: null,
					ignoredUndefined: undefined,
				},
			});

			const expectedUrl: string =
				"https://api.example.com/search?q=vitest&page=1&active=true";
			expect(mockFetch).toHaveBeenCalledWith(expectedUrl, expect.any(Object));
		});
	});

	describe("Headers & Body Handling", () => {
		it("should prepend 'Bearer ' to authToken if missing", async () => {
			const mockFetch: ReturnType<typeof vi.fn> = vi
				.mocked(fetch)
				.mockResolvedValue(new Response(null, { status: 200 }));

			await httpRequest({
				method: HttpMethod.GET,
				endpoint: "/profile",
				authToken: "my-token-123",
			});

			expect(mockFetch).toHaveBeenCalledWith(
				expect.any(String),
				expect.objectContaining({
					headers: {
						"Content-Type": "application/json",
						Authorization: "Bearer my-token-123",
					},
				}),
			);
		});

		it("should preserve existing 'Bearer ' in authToken", async () => {
			const mockFetch: ReturnType<typeof vi.fn> = vi
				.mocked(fetch)
				.mockResolvedValue(new Response(null, { status: 200 }));

			await httpRequest({
				method: HttpMethod.GET,
				endpoint: "/profile",
				authToken: "Bearer my-token-123",
			});

			expect(mockFetch).toHaveBeenCalledWith(
				expect.any(String),
				expect.objectContaining({
					headers: expect.objectContaining({
						Authorization: "Bearer my-token-123",
					}),
				}),
			);
		});

		it("should include stringified body for non-GET requests", async () => {
			const mockFetch: ReturnType<typeof vi.fn> = vi
				.mocked(fetch)
				.mockResolvedValue(new Response(null, { status: 200 }));
			const bodyData: { name: string; age: number } = { name: "John", age: 30 };

			await httpRequest({
				method: HttpMethod.POST,
				endpoint: "/users",
				body: bodyData,
			});

			expect(mockFetch).toHaveBeenCalledWith(
				expect.any(String),
				expect.objectContaining({
					method: HttpMethod.POST,
					body: JSON.stringify(bodyData),
				}),
			);
		});

		it("should ignore body for GET requests", async () => {
			const mockFetch: ReturnType<typeof vi.fn> = vi
				.mocked(fetch)
				.mockResolvedValue(new Response(null, { status: 200 }));

			await httpRequest({
				method: HttpMethod.GET,
				endpoint: "/users",
				body: { ignored: "data" },
			});

			expect(mockFetch).toHaveBeenCalledWith(
				expect.any(String),
				expect.objectContaining({
					method: HttpMethod.GET,
				}),
			);
			expect(mockFetch.mock.calls[0][1]).not.toHaveProperty("body");
		});
	});

	describe("Response Parsing", () => {
		it("should parse JSON data when content-type includes application/json", async () => {
			const mockData: { id: number; name: string } = { id: 1, name: "Test" };
			vi.mocked(fetch).mockResolvedValue(
				new Response(JSON.stringify(mockData), {
					status: 200,
					headers: { "Content-Type": "application/json" },
				}),
			);

			const response: ApiResponse<{ id: number; name: string }> =
				await httpRequest<{ id: number; name: string }>({
					method: HttpMethod.GET,
					endpoint: "/items/1",
				});

			expect(response).toEqual({
				status: 200,
				data: mockData,
			});
		});

		it("should return undefined data for non-JSON responses", async () => {
			vi.mocked(fetch).mockResolvedValue(
				new Response("Plain text response", {
					status: 200,
					headers: { "Content-Type": "text/plain" },
				}),
			);

			const response: ApiResponse<undefined> = await httpRequest({
				method: HttpMethod.GET,
				endpoint: "/text",
			});

			expect(response).toEqual({
				status: 200,
				data: undefined,
			});
		});
	});

	describe("HTTP Error Handling", () => {
		const testCases: [number, string][] = [
			[400, "Bad request !"],
			[401, "Unauthorized !"],
			[
				403,
				"Forbidden! Either your are not connected on allowed network or accessing outside work hours",
			],
			[404, "Not found !"],
			[409, "Conflict !"],
			[422, "Unprocessable entity !"],
			[429, "Too many requests !"],
			[500, "Internal server error !"],
			[502, "Bad gateway !"],
			[503, "Service unavailable !"],
			[504, "Gateway timeout !"],
		];

		it.each(testCases)(
			"should throw '%s' error for HTTP %i status",
			async (status, expectedErrorMessage) => {
				vi.mocked(fetch).mockResolvedValue(new Response(null, { status }));

				await expect(
					httpRequest({ method: HttpMethod.GET, endpoint: "/error" }),
				).rejects.toThrow(expectedErrorMessage);
			},
		);

		it("should throw 'Unhandled error !' for unmapped non-ok HTTP statuses", async () => {
			vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 418 }));

			await expect(
				httpRequest({ method: HttpMethod.GET, endpoint: "/teapot" }),
			).rejects.toThrow("Unhandled error !");
		});

		it("should log errors to console for status 500+", async () => {
			vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 500 }));

			await expect(
				httpRequest({ method: HttpMethod.GET, endpoint: "/server-error" }),
			).rejects.toThrow("Internal server error !");

			expect(console.error).toHaveBeenCalled();
		});
	});
});
