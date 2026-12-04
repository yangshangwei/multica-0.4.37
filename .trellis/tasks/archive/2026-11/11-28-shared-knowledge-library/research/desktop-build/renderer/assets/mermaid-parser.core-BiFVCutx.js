const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./info-OMHHGYJF-xBHVBxTR.js","./chunk-K5T4RW27-BTqyHZkS.js","./chunk-DMyn8EQL.js","./isEmpty-DaXF__NK.js","./_baseFor-B2qtocWU.js","./reduce-CQ2A1iEs.js","./flatten-D8Bjq7lS.js","./chunk-KGLVRYIC-CHVxVBDz.js","./packet-4T2RLAQJ-BPHBQKum.js","./chunk-FOC6F5B3-3zvu8rRi.js","./pie-ZZUOXDRM-C8o4YMRu.js","./chunk-AA7GKIK3-d08YxYi3.js","./treeView-SZITEDCU-BQZXIwkE.js","./chunk-ORNJ4GCN-BTuZwhir.js","./architecture-YZFGNWBL-BXy_3oad.js","./chunk-7N4EOEYR-Q2XtZHZH.js","./gitGraph-7Q5UKJZL-CLZqyUIr.js","./chunk-67CJDMHE-D8fQQuXi.js","./radar-PYXPWWZC-CAc8YNC6.js","./chunk-2KRD3SAO-CJ2ClyJI.js","./treemap-W4RFUUIX-CfagGCRl.js","./chunk-LIHQZDEY-DQDiUA92.js","./wardley-RL74JXVD-DOqwm7bB.js","./chunk-CIAEETIT-DSXPKxP1.js"])))=>i.map(i=>d[i]);
import { N as __vitePreload } from "./index-BmQMPwjT.js";
import { m as __name } from "./chunk-K5T4RW27-BTqyHZkS.js";
//#region ../../node_modules/.pnpm/@mermaid-js+parser@1.1.0/node_modules/@mermaid-js/parser/dist/mermaid-parser.core.mjs
var parsers = {};
var initializers = {
	info: /* @__PURE__ */ __name(async () => {
		const { createInfoServices: createInfoServices2 } = await __vitePreload(async () => {
			const { createInfoServices: createInfoServices2 } = await import("./info-OMHHGYJF-xBHVBxTR.js");
			return { createInfoServices: createInfoServices2 };
		}, __vite__mapDeps([0,1,2,3,4,5,6,7]), import.meta.url);
		parsers.info = createInfoServices2().Info.parser.LangiumParser;
	}, "info"),
	packet: /* @__PURE__ */ __name(async () => {
		const { createPacketServices: createPacketServices2 } = await __vitePreload(async () => {
			const { createPacketServices: createPacketServices2 } = await import("./packet-4T2RLAQJ-BPHBQKum.js");
			return { createPacketServices: createPacketServices2 };
		}, __vite__mapDeps([8,1,2,3,4,5,6,9]), import.meta.url);
		parsers.packet = createPacketServices2().Packet.parser.LangiumParser;
	}, "packet"),
	pie: /* @__PURE__ */ __name(async () => {
		const { createPieServices: createPieServices2 } = await __vitePreload(async () => {
			const { createPieServices: createPieServices2 } = await import("./pie-ZZUOXDRM-C8o4YMRu.js");
			return { createPieServices: createPieServices2 };
		}, __vite__mapDeps([10,1,2,3,4,5,6,11]), import.meta.url);
		parsers.pie = createPieServices2().Pie.parser.LangiumParser;
	}, "pie"),
	treeView: /* @__PURE__ */ __name(async () => {
		const { createTreeViewServices: createTreeViewServices2 } = await __vitePreload(async () => {
			const { createTreeViewServices: createTreeViewServices2 } = await import("./treeView-SZITEDCU-BQZXIwkE.js");
			return { createTreeViewServices: createTreeViewServices2 };
		}, __vite__mapDeps([12,1,2,3,4,5,6,13]), import.meta.url);
		parsers.treeView = createTreeViewServices2().TreeView.parser.LangiumParser;
	}, "treeView"),
	architecture: /* @__PURE__ */ __name(async () => {
		const { createArchitectureServices: createArchitectureServices2 } = await __vitePreload(async () => {
			const { createArchitectureServices: createArchitectureServices2 } = await import("./architecture-YZFGNWBL-BXy_3oad.js");
			return { createArchitectureServices: createArchitectureServices2 };
		}, __vite__mapDeps([14,1,2,3,4,5,6,15]), import.meta.url);
		parsers.architecture = createArchitectureServices2().Architecture.parser.LangiumParser;
	}, "architecture"),
	gitGraph: /* @__PURE__ */ __name(async () => {
		const { createGitGraphServices: createGitGraphServices2 } = await __vitePreload(async () => {
			const { createGitGraphServices: createGitGraphServices2 } = await import("./gitGraph-7Q5UKJZL-CLZqyUIr.js");
			return { createGitGraphServices: createGitGraphServices2 };
		}, __vite__mapDeps([16,1,2,3,4,5,6,17]), import.meta.url);
		parsers.gitGraph = createGitGraphServices2().GitGraph.parser.LangiumParser;
	}, "gitGraph"),
	radar: /* @__PURE__ */ __name(async () => {
		const { createRadarServices: createRadarServices2 } = await __vitePreload(async () => {
			const { createRadarServices: createRadarServices2 } = await import("./radar-PYXPWWZC-CAc8YNC6.js");
			return { createRadarServices: createRadarServices2 };
		}, __vite__mapDeps([18,1,2,3,4,5,6,19]), import.meta.url);
		parsers.radar = createRadarServices2().Radar.parser.LangiumParser;
	}, "radar"),
	treemap: /* @__PURE__ */ __name(async () => {
		const { createTreemapServices: createTreemapServices2 } = await __vitePreload(async () => {
			const { createTreemapServices: createTreemapServices2 } = await import("./treemap-W4RFUUIX-CfagGCRl.js");
			return { createTreemapServices: createTreemapServices2 };
		}, __vite__mapDeps([20,1,2,3,4,5,6,21]), import.meta.url);
		parsers.treemap = createTreemapServices2().Treemap.parser.LangiumParser;
	}, "treemap"),
	wardley: /* @__PURE__ */ __name(async () => {
		const { createWardleyServices: createWardleyServices2 } = await __vitePreload(async () => {
			const { createWardleyServices: createWardleyServices2 } = await import("./wardley-RL74JXVD-DOqwm7bB.js");
			return { createWardleyServices: createWardleyServices2 };
		}, __vite__mapDeps([22,1,2,3,4,5,6,23]), import.meta.url);
		parsers.wardley = createWardleyServices2().Wardley.parser.LangiumParser;
	}, "wardley")
};
async function parse(diagramType, text) {
	const initializer = initializers[diagramType];
	if (!initializer) throw new Error(`Unknown diagram type: ${diagramType}`);
	if (!parsers[diagramType]) await initializer();
	const result = parsers[diagramType].parse(text);
	if (result.lexerErrors.length > 0 || result.parserErrors.length > 0) throw new MermaidParseError(result);
	return result.value;
}
__name(parse, "parse");
var MermaidParseError = class extends Error {
	constructor(result) {
		const lexerErrors = result.lexerErrors.map((err) => {
			return `Lexer error on line ${err.line !== void 0 && !isNaN(err.line) ? err.line : "?"}, column ${err.column !== void 0 && !isNaN(err.column) ? err.column : "?"}: ${err.message}`;
		}).join("\n");
		const parserErrors = result.parserErrors.map((err) => {
			return `Parse error on line ${err.token.startLine !== void 0 && !isNaN(err.token.startLine) ? err.token.startLine : "?"}, column ${err.token.startColumn !== void 0 && !isNaN(err.token.startColumn) ? err.token.startColumn : "?"}: ${err.message}`;
		}).join("\n");
		super(`Parsing failed: ${lexerErrors} ${parserErrors}`);
		this.result = result;
	}
	static {
		__name(this, "MermaidParseError");
	}
};
//#endregion
export { parse as t };
