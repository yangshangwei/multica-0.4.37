const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./dagre-KV5264BT-CgkjZHMm.js","./dist-sPqg7u8D.js","./chunk-DMyn8EQL.js","./chunk-U2HBQHQK-DgW6pVXY.js","./src-DeL6Eu4t.js","./string-DX67J-dC.js","./chunk-5PVQY5BW-JEiW77mv.js","./index-BmQMPwjT.js","./linear-CHeh8afs.js","./defaultLocale-Bqk1zAp4.js","./init-CouYEZsL.js","./path-C4cg9d27.js","./ordinal-DBp1GdsX.js","./array-B1Asfwrk.js","./step-KnrPYHtN.js","./katex-BdxGl2qA.js","./index-Q1ZijERF.css","./chunk-ICPOFSXX-Bcl5V4Kx.js","./_baseFor-B2qtocWU.js","./dagre-wESLl4u0.js","./graphlib-Brjrgg_I.js","./isEmpty-DaXF__NK.js","./reduce-CQ2A1iEs.js","./flatten-D8Bjq7lS.js","./clone-CGfbLIXi.js","./chunk-5FUZZQ4R-BnssI0rm.js","./chunk-X2U36JSP-Batk2kWt.js","./chunk-ZZ45TVLE-uuBdiURC.js","./rough.esm-B-XBcj0e.js","./chunk-BSJP7CBP-YTxxECy_.js","./chunk-ENJZ2VHE-BKYFPzAZ.js","./cose-bilkent-S5V4N54A-CXg6GBqD.js","./cytoscape.esm-Di8vV34l.js"])))=>i.map(i=>d[i]);
import { u as interpolateToCurve } from "./chunk-5PVQY5BW-JEiW77mv.js";
import { i as log, r as __name } from "./src-DeL6Eu4t.js";
import { N as __vitePreload } from "./index-BmQMPwjT.js";
import { s as common_default, y as getConfig } from "./chunk-ICPOFSXX-Bcl5V4Kx.js";
import { a as insertNode, i as insertCluster, s as labelHelper } from "./chunk-5FUZZQ4R-BnssI0rm.js";
import { a as positionEdgeLabel, i as markers_default, n as insertEdge, r as insertEdgeLabel } from "./chunk-ENJZ2VHE-BKYFPzAZ.js";
//#region ../../node_modules/.pnpm/mermaid@11.14.0/node_modules/mermaid/dist/chunks/mermaid.core/chunk-336JU56O.mjs
var internalHelpers = {
	common: common_default,
	getConfig,
	insertCluster,
	insertEdge,
	insertEdgeLabel,
	insertMarkers: markers_default,
	insertNode,
	interpolateToCurve,
	labelHelper,
	log,
	positionEdgeLabel
};
var layoutAlgorithms = {};
var registerLayoutLoaders = /* @__PURE__ */ __name((loaders) => {
	for (const loader of loaders) layoutAlgorithms[loader.name] = loader;
}, "registerLayoutLoaders");
(/* @__PURE__ */ __name(() => {
	registerLayoutLoaders([{
		name: "dagre",
		loader: /* @__PURE__ */ __name(async () => await __vitePreload(() => import("./dagre-KV5264BT-CgkjZHMm.js"), __vite__mapDeps([0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30]), import.meta.url), "loader")
	}, ...[{
		name: "cose-bilkent",
		loader: /* @__PURE__ */ __name(async () => await __vitePreload(() => import("./cose-bilkent-S5V4N54A-CXg6GBqD.js"), __vite__mapDeps([31,2,32,4,5]), import.meta.url), "loader")
	}]]);
}, "registerDefaultLayoutLoaders"))();
var render = /* @__PURE__ */ __name(async (data4Layout, svg) => {
	if (!(data4Layout.layoutAlgorithm in layoutAlgorithms)) throw new Error(`Unknown layout algorithm: ${data4Layout.layoutAlgorithm}`);
	if (data4Layout.diagramId) for (const node of data4Layout.nodes) {
		const originalDomId = node.domId || node.id;
		node.domId = `${data4Layout.diagramId}-${originalDomId}`;
	}
	const layoutDefinition = layoutAlgorithms[data4Layout.layoutAlgorithm];
	const layoutRenderer = await layoutDefinition.loader();
	const { theme, themeVariables } = data4Layout.config;
	const { useGradient, gradientStart, gradientStop } = themeVariables;
	const svgId = svg.attr("id");
	svg.append("defs").append("filter").attr("id", `${svgId}-drop-shadow`).attr("height", "130%").attr("width", "130%").append("feDropShadow").attr("dx", "4").attr("dy", "4").attr("stdDeviation", 0).attr("flood-opacity", "0.06").attr("flood-color", `${theme?.includes("dark") ? "#FFFFFF" : "#000000"}`);
	svg.append("defs").append("filter").attr("id", `${svgId}-drop-shadow-small`).attr("height", "150%").attr("width", "150%").append("feDropShadow").attr("dx", "2").attr("dy", "2").attr("stdDeviation", 0).attr("flood-opacity", "0.06").attr("flood-color", `${theme?.includes("dark") ? "#FFFFFF" : "#000000"}`);
	if (useGradient) {
		const gradient = svg.append("linearGradient").attr("id", svg.attr("id") + "-gradient").attr("gradientUnits", "objectBoundingBox").attr("x1", "0%").attr("y1", "0%").attr("x2", "100%").attr("y2", "0%");
		gradient.append("svg:stop").attr("offset", "0%").attr("stop-color", gradientStart).attr("stop-opacity", 1);
		gradient.append("svg:stop").attr("offset", "100%").attr("stop-color", gradientStop).attr("stop-opacity", 1);
	}
	return layoutRenderer.render(data4Layout, svg, internalHelpers, { algorithm: layoutDefinition.algorithm });
}, "render");
var getRegisteredLayoutAlgorithm = /* @__PURE__ */ __name((algorithm = "", { fallback = "dagre" } = {}) => {
	if (algorithm in layoutAlgorithms) return algorithm;
	if (fallback in layoutAlgorithms) {
		log.warn(`Layout algorithm ${algorithm} is not registered. Using ${fallback} as fallback.`);
		return fallback;
	}
	throw new Error(`Both layout algorithms ${algorithm} and ${fallback} are not registered.`);
}, "getRegisteredLayoutAlgorithm");
//#endregion
export { registerLayoutLoaders as n, render as r, getRegisteredLayoutAlgorithm as t };
