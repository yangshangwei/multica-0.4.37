/** Test transport for an upgraded server; individual tests still own business responses. */
export function withHumanDeliveryContract(fetcher: (input: string, init: RequestInit) => Promise<Response>): typeof fetch {
  return async (input, init) => {
    if (String(input).endsWith("/api/collaboration/creation-options") && init?.cache === "no-store") {
      return new Response(JSON.stringify({ human_delivery_version: 1 }));
    }
    return fetcher(String(input), init ?? {});
  };
}
