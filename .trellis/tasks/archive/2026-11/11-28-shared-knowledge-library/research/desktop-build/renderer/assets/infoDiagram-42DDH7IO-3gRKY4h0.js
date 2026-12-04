import { i as log, r as __name } from "./src-DeL6Eu4t.js";
import "./chunk-K5T4RW27-BTqyHZkS.js";
import "./chunk-7N4EOEYR-Q2XtZHZH.js";
import "./chunk-67CJDMHE-D8fQQuXi.js";
import "./chunk-KGLVRYIC-CHVxVBDz.js";
import "./chunk-FOC6F5B3-3zvu8rRi.js";
import "./chunk-AA7GKIK3-d08YxYi3.js";
import "./chunk-2KRD3SAO-CJ2ClyJI.js";
import "./chunk-ORNJ4GCN-BTuZwhir.js";
import "./chunk-LIHQZDEY-DQDiUA92.js";
import "./chunk-CIAEETIT-DSXPKxP1.js";
import { c as configureSvgSize } from "./chunk-ICPOFSXX-CA5wAxmN.js";
import { t as selectSvgElement } from "./chunk-426QAEUC-C0i6sElQ.js";
import { t as parse } from "./mermaid-parser.core-CJEbwaNG.js";
//#region ../../node_modules/.pnpm/mermaid@11.14.0/node_modules/mermaid/dist/chunks/mermaid.core/infoDiagram-42DDH7IO.mjs
var parser = { parse: /* @__PURE__ */ __name(async (input) => {
	const ast = await parse("info", input);
	log.debug(ast);
}, "parse") };
var DEFAULT_INFO_DB = { version: "11.14.0" };
var diagram = {
	parser,
	db: { getVersion: /* @__PURE__ */ __name(() => DEFAULT_INFO_DB.version, "getVersion") },
	renderer: { draw: /* @__PURE__ */ __name((text, id, version) => {
		log.debug("rendering info diagram\n" + text);
		const svg = selectSvgElement(id);
		configureSvgSize(svg, 100, 400, true);
		svg.append("g").append("text").attr("x", 100).attr("y", 40).attr("class", "version").attr("font-size", 32).style("text-anchor", "middle").text(`v${version}`);
	}, "draw") }
};
//#endregion
export { diagram };
