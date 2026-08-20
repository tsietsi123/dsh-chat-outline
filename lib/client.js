window.__ModuleLoader__.load({
	id: "@dsh-external/dsh-chat-outline",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		//#region \0rolldown/runtime.js
		var __create = Object.create;
		var __defProp = Object.defineProperty;
		var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
		var __getOwnPropNames = Object.getOwnPropertyNames;
		var __getProtoOf = Object.getPrototypeOf;
		var __hasOwnProp = Object.prototype.hasOwnProperty;
		var __copyProps = (to, from, except, desc) => {
			if (from && typeof from === "object" || typeof from === "function") for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
				key = keys[i];
				if (!__hasOwnProp.call(to, key) && key !== except) __defProp(to, key, {
					get: ((k) => from[k]).bind(null, key),
					enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
				});
			}
			return to;
		};
		var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", {
			value: mod,
			enumerable: true
		}) : target, mod));
		//#endregion
		let react = require("react");
		react = __toESM(react, 1);
		let react_jsx_runtime = require("react/jsx-runtime");
		//#region src/client/questions.ts
		const CACHE_PREFIX = "dsh-chat-outline.q.v2.";
		const CACHE_VERSION = 2;
		function cacheKey(sessionId) {
			return CACHE_PREFIX + sessionId;
		}
		function loadCache(sessionId) {
			try {
				const raw = localStorage.getItem(cacheKey(sessionId));
				if (!raw) return null;
				const parsed = JSON.parse(raw);
				if (parsed.v !== CACHE_VERSION || !Array.isArray(parsed.items)) return null;
				const items = parsed.items.filter(isOutlineItem);
				if (items.length === 0) return null;
				return {
					items,
					minSeq: typeof parsed.minSeq === "number" ? parsed.minSeq : Math.min(...items.map((i) => i.seq)),
					maxSeq: typeof parsed.maxSeq === "number" ? parsed.maxSeq : Math.max(...items.map((i) => i.seq)),
					complete: parsed.complete === true
				};
			} catch {
				return null;
			}
		}
		function saveCache(sessionId, index) {
			try {
				localStorage.setItem(cacheKey(sessionId), JSON.stringify({
					v: CACHE_VERSION,
					items: index.items,
					minSeq: index.minSeq,
					maxSeq: index.maxSeq,
					complete: index.complete
				}));
			} catch {}
		}
		function isOutlineItem(value) {
			if (typeof value !== "object" || value === null) return false;
			const item = value;
			if (item.kind !== "question" && item.kind !== "answer" && item.kind !== "compaction" || typeof item.seq !== "number") return false;
			if (item.kind === "answer" && item.questionSeq !== null && typeof item.questionSeq !== "number") return false;
			return true;
		}
		/** 剥行内 Markdown（链接/行内代码/粗体/斜体/前导符号），折叠空白。 */
		function cleanInline(text) {
			return text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/`([^`]*)`/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/(^|[^*])\*([^*]+)\*/g, "$1$2").replace(/^[>#\-\s]+/, "").replace(/\s+/g, " ").trim();
		}
		function truncate(text, max) {
			if (text.length <= max) return text;
			return text.slice(0, max) + "…";
		}
		const HEADING_LINE_RE = /^\s*(#{1,6})\s+(.+?)\s*$/;
		/**
		* 回答首句：标题行即首句（去井号）；否则按 。！？!? 或换行取第一句；
		* 剥行内 Markdown 后截断。
		*/
		function firstSentence(raw) {
			const firstNonEmpty = raw.split("\n").find((line) => line.trim() !== "");
			if (firstNonEmpty !== void 0) {
				const heading = firstNonEmpty.match(HEADING_LINE_RE);
				if (heading !== null) return truncate(cleanInline(heading[2]), 60);
			}
			const body = raw.replace(/^#{1,6}\s+/gm, "");
			const sentence = body.match(/[^。！？!?\n]+[。！？!?]?/);
			return truncate(cleanInline(sentence ? sentence[0] : body), 60);
		}
		/** 从消息内容提取提问文本；无文本但有内容 → '[图片]'；空内容 → null。 */
		function questionText(content) {
			if (!Array.isArray(content) || content.length === 0) return null;
			for (const block of content) if (block && block.type === "text" && typeof block.text === "string" && block.text.trim() !== "") return block.text.trim().replace(/\s+/g, " ");
			return "[图片]";
		}
		/** 拼接内容的所有文本块（回答首句的原始材料）。 */
		function joinTextBlocks(content) {
			if (!Array.isArray(content)) return "";
			let out = "";
			for (const block of content) if (block && block.type === "text" && typeof block.text === "string") out += (out ? "\n" : "") + block.text;
			return out;
		}
		/** 是否用户提问（append 表面事件 + 人类来源；排除 context 注入与压缩检查点）。 */
		function isQuestionEvent(event) {
			if (event.type !== "user/message") return false;
			if (event.surfaceOp !== "append") return false;
			return (event.data?.source)?.kind === "user";
		}
		/** 是否回答消息（append 表面事件，含文本才产生条目）。 */
		function isAnswerEvent(event) {
			if (event.type !== "assistant/message") return false;
			if (event.surfaceOp !== "append") return false;
			return true;
		}
		/** 是否压缩检查点（占位消息，surfaceOp 为 replace）。 */
		function isCompactionCheckpoint(event) {
			if (event.type !== "user/message") return false;
			const source = event.data?.source;
			return source?.kind === "plugin" && source.plugin === "compact";
		}
		/** 从一页历史事件中提取原始记录（归属在折叠阶段统一处理）。 */
		function pageFromEvents(events) {
			let minSeq = Number.POSITIVE_INFINITY;
			let maxSeq = Number.NEGATIVE_INFINITY;
			const records = [];
			for (const event of events) {
				if (typeof event.seq !== "number") continue;
				minSeq = Math.min(minSeq, event.seq);
				maxSeq = Math.max(maxSeq, event.seq);
				if (isCompactionCheckpoint(event)) {
					records.push({
						kind: "compaction",
						seq: event.seq,
						time: event.time
					});
					continue;
				}
				if (isQuestionEvent(event)) {
					const text = questionText(event.data?.content);
					if (text === null) continue;
					records.push({
						kind: "question",
						seq: event.seq,
						time: event.time,
						text,
						id: event.data?.id
					});
					continue;
				}
				if (isAnswerEvent(event)) {
					const text = joinTextBlocks(event.data?.message?.content);
					if (!text.trim()) continue;
					records.push({
						kind: "answer",
						seq: event.seq,
						time: event.time,
						text: firstSentence(text)
					});
				}
			}
			if (minSeq === Number.POSITIVE_INFINITY) return {
				minSeq: 0,
				maxSeq: 0,
				records: []
			};
			return {
				minSeq,
				maxSeq,
				records
			};
		}
		/**
		* 折叠：按 seq 顺序遍历记录，回答挂到最近提问（最近提问归属）。
		* @param seedQuestion - 折叠起点之前的最后一个提问 seq（增量校正时来自缓存）。
		*/
		function foldRecords(records, seedQuestion) {
			const sorted = [...records].sort((a, b) => a.seq - b.seq);
			const items = [];
			let currentQuestion = seedQuestion;
			for (const record of sorted) if (record.kind === "question") {
				currentQuestion = record.seq;
				items.push({
					kind: "question",
					seq: record.seq,
					time: record.time,
					text: record.text ?? "",
					id: record.id
				});
			} else if (record.kind === "answer") items.push({
				kind: "answer",
				seq: record.seq,
				time: record.time,
				text: record.text ?? "",
				questionSeq: currentQuestion
			});
			else items.push({
				kind: "compaction",
				seq: record.seq,
				time: record.time
			});
			return items;
		}
		/** 把新折叠条目并入现有索引：覆盖范围内的旧条目按日志现状校正（含压缩移除），范围外保留。 */
		function mergeItems(existing, incoming, coveredMin, coveredMax) {
			if (incoming.length === 0 && coveredMin > coveredMax) return existing;
			const bySeq = /* @__PURE__ */ new Map();
			for (const item of existing) bySeq.set(item.seq, item);
			for (const key of [...bySeq.keys()]) if (key >= coveredMin && key <= coveredMax) bySeq.delete(key);
			for (const item of incoming) bySeq.set(item.seq, item);
			return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
		}
		/**
		* 归一化：每个提问只保留第一条（seq 最小）回答；无归属回答全部保留。
		* 统一作用于 history 拉取、增量校正与实时合并三条路径，
		* 使存量缓存（曾存多条回答）在下次校正时自动收敛。
		*/
		function keepFirstAnswerPerQuestion(items) {
			const firstByQuestion = /* @__PURE__ */ new Map();
			const others = [];
			for (const item of items) if (item.kind === "answer" && item.questionSeq !== null) {
				const existing = firstByQuestion.get(item.questionSeq);
				if (existing === void 0 || item.seq < existing.seq) firstByQuestion.set(item.questionSeq, item);
			} else others.push(item);
			return [...others, ...firstByQuestion.values()].sort((a, b) => a.seq - b.seq);
		}
		/** 索引范围信息。 */
		function indexBounds(items) {
			if (items.length === 0) return {
				minSeq: 0,
				maxSeq: 0
			};
			let minSeq = Number.POSITIVE_INFINITY;
			let maxSeq = Number.NEGATIVE_INFINITY;
			for (const item of items) {
				minSeq = Math.min(minSeq, item.seq);
				maxSeq = Math.max(maxSeq, item.seq);
			}
			return {
				minSeq,
				maxSeq
			};
		}
		/** 从缓存索引里取折叠起点（seq 小于给定值的最晚提问）。 */
		function seedQuestionFrom(items, beforeSeq) {
			let seed = null;
			for (const item of items) if (item.kind === "question" && item.seq < beforeSeq) {
				if (seed === null || item.seq > seed) seed = item.seq;
			}
			return seed;
		}
		/**
		* 从尾部逐页拉取全部历史并折叠成两级条目。
		*/
		async function fetchAllQuestions(api, sessionId, signal) {
			const pages = [];
			let beforeSeq;
			let complete = false;
			for (let pageIndex = 0; pageIndex < 100; pageIndex++) {
				if (signal?.aborted) break;
				const response = await api.sessions.history({
					sessionId,
					beforeSeq,
					maxMessages: 50
				}, signal);
				if (!response.result.ok) throw new Error("history failed");
				const events = response.result.value.events;
				if (events.length === 0) {
					complete = true;
					break;
				}
				pages.push(pageFromEvents(events.map((entry) => entry.event)));
				beforeSeq = events[0].event.seq;
				if (!response.result.value.hasMore) {
					complete = true;
					break;
				}
			}
			const records = pages.flatMap((page) => page.records);
			const coveredMin = pages.length > 0 ? Math.min(...pages.map((page) => page.minSeq)) : 1;
			const coveredMax = pages.length > 0 ? Math.max(...pages.map((page) => page.maxSeq)) : 0;
			return {
				items: keepFirstAnswerPerQuestion(foldRecords(records, null)),
				complete,
				coveredMin,
				coveredMax
			};
		}
		/**
		* 增量校正：从尾部拉取，直到覆盖缓存已知范围（或翻到日志开头）。
		* 任一新页出现压缩检查点时，继续拉完剩余页（压缩会让下方缓存失效）。
		*/
		async function refreshFromCache(api, sessionId, cached, signal) {
			const pages = [];
			let beforeSeq;
			let complete = cached.complete;
			let sawCompaction = false;
			for (let pageIndex = 0; pageIndex < 100; pageIndex++) {
				if (signal?.aborted) break;
				const response = await api.sessions.history({
					sessionId,
					beforeSeq,
					maxMessages: 50
				}, signal);
				if (!response.result.ok) throw new Error("history failed");
				const events = response.result.value.events;
				if (events.length === 0) {
					complete = true;
					break;
				}
				const page = pageFromEvents(events.map((entry) => entry.event));
				pages.push(page);
				if (page.records.some((record) => record.kind === "compaction")) sawCompaction = true;
				beforeSeq = events[0].event.seq;
				if (!response.result.value.hasMore) {
					complete = true;
					break;
				}
				if (!sawCompaction && page.minSeq <= cached.minSeq) break;
			}
			if (pages.length === 0) return {
				items: cached.items,
				complete,
				coveredMin: 1,
				coveredMax: 0
			};
			const records = pages.flatMap((page) => page.records);
			const coveredMin = Math.min(...pages.map((page) => page.minSeq));
			const coveredMax = Math.max(...pages.map((page) => page.maxSeq));
			const seed = seedQuestionFrom(cached.items, coveredMin);
			return {
				items: keepFirstAnswerPerQuestion(mergeItems(cached.items, foldRecords(records, seed), coveredMin, coveredMax)),
				complete,
				coveredMin,
				coveredMax
			};
		}
		//#endregion
		//#region src/client/runtime.ts
		let runtime = null;
		function setRuntime(value) {
			runtime = value;
		}
		function getRuntime() {
			return runtime;
		}
		//#endregion
		//#region src/client/OutlinePanel.tsx
		/**
		* 对话大纲面板 v0.3：提问 + AI 回答首句的两级结构。
		*
		* 数据面：
		* - 完整索引来自会话日志（api.sessions.history 逐页拉取），完全不碰聊天窗口，
		*   阅读位置天然不受影响；localStorage 按会话缓存（v2 格式），打开时先渲染
		*   缓存再静默增量校正。
		* - 实时合并：聊天快照的 user/steering 提问与已结算 assistant 回答并入索引；
		*   流式中的回答（无 finalNode）作为临时覆盖层渲染在所属提问之下。
		* - 压缩检查点投影为「上下文已压缩」分隔标记。
		*
		* 交互：
		* - 悬停条 → 展开面板；移出收起；图钉固定；Esc/关闭按钮收起。
		* - 点击提问/回答：窗口内直接滚动+闪光；窗口外自动逐页 loadOlder 直到目标
		*   进入窗口（上限 MAX_JUMP_PAGES 页），跳转后面板保持展开。
		* - 面板跟随对话滚动高亮当前阅读位置对应的条目（提问或回答）。
		* - 层级：回答缩进为提问的子层（空心点 + 次级色 + 提问行装饰箭头）；
		*   按天分组 + 提问时间戳。
		*
		* 组件只消费框架标准套件（useSession / sessionId），运行时服务经 runtime.ts 桥接。
		*/
		const EXPAND_DELAY = 90;
		const COLLAPSE_DELAY = 280;
		function scrollContainer() {
			return document.querySelector("[data-conversation-scroll]");
		}
		function anchorRow(key) {
			const el = (scrollContainer() ?? document).querySelector(`[data-chat-anchor-key="${CSS.escape(key)}"]`);
			return el instanceof HTMLElement ? el : null;
		}
		function startOfDay(value) {
			return new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
		}
		function dayLabel(time) {
			const date = new Date(time);
			const now = /* @__PURE__ */ new Date();
			const diffDays = Math.round((startOfDay(now) - startOfDay(date)) / 864e5);
			if (diffDays <= 0) return "今天";
			if (diffDays === 1) return "昨天";
			if (date.getFullYear() === now.getFullYear()) return `${date.getMonth() + 1}月${date.getDate()}日`;
			return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
		}
		function timeLabel(time) {
			const date = new Date(time);
			const pad = (value) => String(value).padStart(2, "0");
			return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
		}
		function snapshotFacts(chat) {
			const questions = [];
			const answers = [];
			const partials = [];
			const seqToKey = /* @__PURE__ */ new Map();
			const snapshot = chat;
			if (!snapshot || !Array.isArray(snapshot.order) || !snapshot.nodes) return {
				questions,
				answers,
				partials,
				seqToKey
			};
			let lastQuestionSeq = null;
			for (const key of snapshot.order) {
				const node = snapshot.nodes.get(key);
				if (!node || node.visibility === "hidden") continue;
				const data = node.data;
				if (!data) continue;
				if (data.kind === "user" || data.kind === "steering") {
					if (typeof data.seq !== "number") continue;
					seqToKey.set(data.seq, key);
					lastQuestionSeq = data.seq;
					const text = questionText(data.content);
					if (text !== null) questions.push({
						kind: "question",
						seq: data.seq,
						time: data.time ?? 0,
						text
					});
					continue;
				}
				if (node.kind === "assistant-step") {
					const finalNode = data.finalNode;
					if (finalNode && finalNode.interrupted !== true && typeof finalNode.seq === "number") {
						seqToKey.set(finalNode.seq, key);
						const text = blocksText(finalNode.blocks ?? data.blocks);
						if (text) answers.push({
							kind: "answer",
							seq: finalNode.seq,
							time: finalNode.time ?? data.time ?? 0,
							text,
							questionSeq: lastQuestionSeq
						});
					} else if (!finalNode) {
						const text = blocksText(data.blocks);
						if (text) partials.push({
							key,
							time: data.time ?? 0,
							text,
							questionSeq: lastQuestionSeq
						});
					}
					continue;
				}
				if (node.kind === "compaction" && typeof data.seq === "number") seqToKey.set(data.seq, key);
			}
			return {
				questions,
				answers,
				partials,
				seqToKey
			};
		}
		function blocksText(blocks) {
			if (!Array.isArray(blocks)) return "";
			let out = "";
			for (const block of blocks) if (block && block.kind === "text" && typeof block.text === "string" && block.text.trim() !== "") out += (out ? "\n" : "") + block.text;
			return out.trim() ? firstSentence(out) : "";
		}
		function buildRows(items, partials) {
			const rows = [];
			const childrenSeqs = /* @__PURE__ */ new Set();
			for (const item of items) if (item.kind === "answer" && item.questionSeq !== null) childrenSeqs.add(item.questionSeq);
			for (const partial of partials) if (partial.questionSeq !== null) childrenSeqs.add(partial.questionSeq);
			const overlayByQuestion = /* @__PURE__ */ new Map();
			for (const partial of partials) {
				const list = overlayByQuestion.get(partial.questionSeq);
				if (list) list.push(partial);
				else overlayByQuestion.set(partial.questionSeq, [partial]);
			}
			let lastDay = "";
			let lastQuestionSeq = null;
			let pending = [];
			const flush = () => {
				for (const answer of pending) rows.push({
					type: "answer",
					item: answer
				});
				pending = [];
			};
			const dayFor = (time) => {
				const label = dayLabel(time);
				if (label !== lastDay) {
					rows.push({
						type: "day",
						label
					});
					lastDay = label;
				}
			};
			for (const item of items) if (item.kind === "question") {
				flush();
				dayFor(item.time);
				rows.push({
					type: "question",
					item,
					hasChildren: childrenSeqs.has(item.seq)
				});
				lastQuestionSeq = item.seq;
				pending = [...overlayByQuestion.get(item.seq) ?? []];
			} else if (item.kind === "answer") {
				if (item.questionSeq !== null && item.questionSeq === lastQuestionSeq) pending.push(item);
				else {
					flush();
					dayFor(item.time);
					rows.push({
						type: "answer",
						item
					});
				}
			} else {
				flush();
				dayFor(item.time);
				rows.push({
					type: "compaction",
					item
				});
			}
			flush();
			for (const partial of overlayByQuestion.get(null) ?? []) {
				dayFor(partial.time);
				rows.push({
					type: "answer",
					item: partial
				});
			}
			return rows;
		}
		function OutlinePanel({ sessionId, useSession }) {
			const chat = useSession((s) => s?.chat);
			const hasMore = useSession((s) => s?.hasMore === true);
			const [cacheInit] = (0, react.useState)(() => loadCache(sessionId));
			const [items, setItems] = (0, react.useState)(() => cacheInit?.items ?? []);
			const [complete, setComplete] = (0, react.useState)(() => cacheInit?.complete ?? false);
			const [phase, setPhase] = (0, react.useState)(() => cacheInit ? "ready" : "loading");
			const [refreshing, setRefreshing] = (0, react.useState)(false);
			const [retryNonce, setRetryNonce] = (0, react.useState)(0);
			const [open, setOpen] = (0, react.useState)(false);
			const [pinned, setPinned] = (0, react.useState)(false);
			const [chatVisible, setChatVisible] = (0, react.useState)(true);
			const [activeSeq, setActiveSeq] = (0, react.useState)(null);
			const [jumpingSeq, setJumpingSeq] = (0, react.useState)(null);
			const [jumpFailed, setJumpFailed] = (0, react.useState)(false);
			const { questions: liveQuestions, answers: liveAnswers, partials, seqToKey } = (0, react.useMemo)(() => snapshotFacts(chat), [chat]);
			const itemsRef = (0, react.useRef)(items);
			itemsRef.current = items;
			const completeRef = (0, react.useRef)(complete);
			completeRef.current = complete;
			const hasMoreRef = (0, react.useRef)(hasMore);
			hasMoreRef.current = hasMore;
			const seqToKeyRef = (0, react.useRef)(seqToKey);
			seqToKeyRef.current = seqToKey;
			const chatVisibleRef = (0, react.useRef)(chatVisible);
			chatVisibleRef.current = chatVisible;
			const pinnedRef = (0, react.useRef)(pinned);
			pinnedRef.current = pinned;
			const timersRef = (0, react.useRef)({});
			const frameRef = (0, react.useRef)(null);
			const jumpingRef = (0, react.useRef)(false);
			const listRef = (0, react.useRef)(null);
			const expanded = open || pinned;
			(0, react.useEffect)(() => {
				let cancelled = false;
				const controller = new AbortController();
				const cached = loadCache(sessionId);
				setItems(cached?.items ?? []);
				setComplete(cached?.complete ?? false);
				setPhase(cached ? "ready" : "loading");
				setRefreshing(true);
				(async () => {
					try {
						const runtime = getRuntime();
						if (!runtime) throw new Error("runtime unavailable");
						const outcome = cached ? await refreshFromCache(runtime.api, sessionId, cached, controller.signal) : await fetchAllQuestions(runtime.api, sessionId, controller.signal);
						if (cancelled) return;
						setItems(outcome.items);
						setComplete(outcome.complete);
						setPhase("ready");
					} catch {
						if (cancelled) return;
						setPhase(cached ? "ready" : "error");
					} finally {
						if (!cancelled) setRefreshing(false);
					}
				})();
				return () => {
					cancelled = true;
					controller.abort();
				};
			}, [sessionId, retryNonce]);
			(0, react.useEffect)(() => {
				if (liveQuestions.length === 0 && liveAnswers.length === 0) return;
				setItems((previous) => {
					const bySeq = new Map(previous.map((item) => [item.seq, item]));
					let changed = false;
					for (const question of liveQuestions) {
						const existing = bySeq.get(question.seq);
						if (!existing || existing.kind === "question" && existing.text !== question.text) {
							bySeq.set(question.seq, question);
							changed = true;
						}
					}
					for (const answer of liveAnswers) {
						const existing = bySeq.get(answer.seq);
						if (!existing || existing.kind === "answer" && (existing.text !== answer.text || existing.questionSeq !== answer.questionSeq)) {
							bySeq.set(answer.seq, answer);
							changed = true;
						}
					}
					if (!changed) return previous;
					return keepFirstAnswerPerQuestion([...bySeq.values()].sort((a, b) => a.seq - b.seq));
				});
			}, [liveQuestions, liveAnswers]);
			(0, react.useEffect)(() => {
				if (phase !== "ready" || items.length === 0) return;
				const timer = window.setTimeout(() => {
					saveCache(sessionId, {
						items,
						...indexBounds(items),
						complete: completeRef.current
					});
				}, 600);
				return () => window.clearTimeout(timer);
			}, [
				items,
				phase,
				sessionId
			]);
			const cancelTimers = (0, react.useCallback)(() => {
				window.clearTimeout(timersRef.current.expand);
				window.clearTimeout(timersRef.current.collapse);
				timersRef.current = {};
			}, []);
			const openPanel = (0, react.useCallback)(() => {
				cancelTimers();
				if (!chatVisibleRef.current) return;
				timersRef.current.expand = window.setTimeout(() => setOpen(true), EXPAND_DELAY);
			}, [cancelTimers]);
			const closePanel = (0, react.useCallback)(() => {
				cancelTimers();
				if (pinnedRef.current) return;
				timersRef.current.collapse = window.setTimeout(() => setOpen(false), COLLAPSE_DELAY);
			}, [cancelTimers]);
			const togglePanel = (0, react.useCallback)(() => {
				cancelTimers();
				setOpen((value) => !value);
			}, [cancelTimers]);
			(0, react.useEffect)(() => {
				const scrollport = scrollContainer();
				if (!scrollport) return;
				const check = () => {
					const visible = scrollport.querySelector("[data-chat-flow]") !== null;
					setChatVisible(visible);
					if (!visible) {
						setOpen(false);
						setPinned(false);
					}
				};
				check();
				const observer = new MutationObserver(check);
				observer.observe(scrollport, {
					childList: true,
					subtree: true
				});
				return () => observer.disconnect();
			}, [sessionId]);
			const updateActive = (0, react.useCallback)(() => {
				const scrollport = scrollContainer();
				if (!scrollport) return;
				const threshold = scrollport.getBoundingClientRect().top + 88;
				let next = null;
				for (const item of itemsRef.current) {
					const key = seqToKeyRef.current.get(item.seq);
					if (!key) continue;
					const row = anchorRow(key);
					if (!row || !row.isConnected) continue;
					if (row.getBoundingClientRect().top <= threshold) next = item.seq;
					else break;
				}
				setActiveSeq((previous) => previous === next ? previous : next);
			}, []);
			const scheduleActiveUpdate = (0, react.useCallback)(() => {
				if (frameRef.current !== null) return;
				frameRef.current = requestAnimationFrame(() => {
					frameRef.current = null;
					updateActive();
				});
			}, [updateActive]);
			(0, react.useEffect)(() => {
				if (!expanded) return;
				updateActive();
				const scrollport = scrollContainer();
				if (!scrollport) return;
				scrollport.addEventListener("scroll", scheduleActiveUpdate, { passive: true });
				const observer = new ResizeObserver(scheduleActiveUpdate);
				observer.observe(scrollport);
				return () => {
					scrollport.removeEventListener("scroll", scheduleActiveUpdate);
					observer.disconnect();
					if (frameRef.current !== null) {
						cancelAnimationFrame(frameRef.current);
						frameRef.current = null;
					}
				};
			}, [
				expanded,
				updateActive,
				scheduleActiveUpdate
			]);
			(0, react.useEffect)(() => {
				if (!expanded) return;
				updateActive();
			}, [
				items,
				seqToKey,
				expanded,
				updateActive
			]);
			(0, react.useEffect)(() => {
				if (!expanded) return;
				const onKeyDown = (event) => {
					if (event.key === "Escape") {
						setPinned(false);
						setOpen(false);
					}
				};
				window.addEventListener("keydown", onKeyDown);
				return () => window.removeEventListener("keydown", onKeyDown);
			}, [expanded]);
			const jumpTo = (0, react.useCallback)(async (seq) => {
				if (jumpingRef.current) return;
				const runtime = getRuntime();
				let key = seqToKeyRef.current.get(seq);
				let pages = 0;
				if (!key && runtime) {
					jumpingRef.current = true;
					setJumpingSeq(seq);
					try {
						while (!key && pages < 20 && hasMoreRef.current) {
							if (!await runtime.loadOlder(sessionId)) break;
							pages++;
							for (let tick = 0; tick < 10; tick++) {
								await new Promise((resolve) => window.setTimeout(resolve, 40));
								key = seqToKeyRef.current.get(seq);
								if (key || !hasMoreRef.current) break;
							}
						}
					} finally {
						jumpingRef.current = false;
						setJumpingSeq(null);
					}
				}
				if (key) {
					const row = anchorRow(key);
					if (row) {
						row.scrollIntoView({
							behavior: "smooth",
							block: "start"
						});
						row.classList.remove("dso-flash");
						row.offsetWidth;
						row.classList.add("dso-flash");
						window.setTimeout(() => row.classList.remove("dso-flash"), 900);
						return;
					}
				}
				setJumpFailed(true);
				window.setTimeout(() => setJumpFailed(false), 2600);
			}, [sessionId]);
			const questionCount = items.filter((item) => item.kind === "question").length;
			const answerCount = items.filter((item) => item.kind === "answer").length;
			const emptyDone = phase === "ready" && !refreshing && complete && items.length === 0;
			if (!chatVisible || emptyDone) return null;
			const rows = buildRows(items, partials);
			const pinLabel = pinned ? "取消固定" : "固定大纲";
			const footerText = jumpingSeq !== null ? "正在跳转到更早的消息…" : jumpFailed ? "该条目暂不可达（更早的消息未加载）" : refreshing ? "正在同步提问…" : pinned ? "已固定 · 移出不会收起" : "悬停展开 · 移出收起 · Esc 关闭";
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				className: expanded ? "dso-strip dso-stripHidden" : "dso-strip",
				onMouseEnter: openPanel,
				onMouseLeave: closePanel,
				onClick: togglePanel,
				"aria-label": "对话大纲",
				title: "对话大纲（悬停展开）",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
					width: "15",
					height: "15",
					viewBox: "0 0 16 16",
					fill: "none",
					"aria-hidden": "true",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
							cx: "3",
							cy: "4",
							r: "1.4",
							fill: "currentColor"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
							cx: "3",
							cy: "8",
							r: "1.4",
							fill: "currentColor"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
							cx: "3",
							cy: "12",
							r: "1.4",
							fill: "currentColor"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
							d: "M6.5 4H14M6.5 8H14M6.5 12H11.5",
							stroke: "currentColor",
							strokeWidth: "1.4",
							strokeLinecap: "round"
						})
					]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "dso-stripLabel",
					children: "大纲"
				})]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("aside", {
				className: expanded ? "dso-panel dso-panelOpen" : "dso-panel",
				onMouseEnter: cancelTimers,
				onMouseLeave: closePanel,
				"aria-hidden": !expanded,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
						className: "dso-header",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dso-headerTitle",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "dso-title",
								children: "对话大纲"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: "dso-count",
								children: [
									questionCount,
									" 个提问 · ",
									answerCount,
									" 个回答"
								]
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dso-headerActions",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: pinned ? "dso-iconBtn dso-iconBtnActive" : "dso-iconBtn",
								onClick: () => setPinned((value) => !value),
								"aria-label": pinLabel,
								title: pinLabel,
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
									width: "14",
									height: "14",
									viewBox: "0 0 16 16",
									fill: "none",
									"aria-hidden": "true",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
										d: "M9.2 1.8 14.2 6.8 12.6 8.4 11.4 7.2 8.6 10 9.8 12.6 8.2 14.2 3.4 9.4 1.8 12.6 1.8 1.8 9.2 1.8Z",
										fill: pinned ? "currentColor" : "none",
										stroke: "currentColor",
										strokeWidth: "1.3",
										strokeLinejoin: "round"
									})
								})
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "dso-iconBtn",
								onClick: () => {
									setPinned(false);
									setOpen(false);
								},
								"aria-label": "收起大纲",
								title: "收起大纲",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
									width: "14",
									height: "14",
									viewBox: "0 0 16 16",
									fill: "none",
									"aria-hidden": "true",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
										d: "M9.5 3.5 5 8l4.5 4.5",
										stroke: "currentColor",
										strokeWidth: "1.4",
										strokeLinecap: "round",
										strokeLinejoin: "round"
									})
								})
							})]
						})]
					}),
					phase === "loading" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dso-status",
						children: "正在加载提问…"
					}),
					phase === "error" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dso-status",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: "提问加载失败" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dso-retry",
							onClick: () => setRetryNonce((value) => value + 1),
							children: "重试"
						})]
					}),
					phase === "ready" && items.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dso-status",
						children: "正在同步提问…"
					}),
					phase === "ready" && items.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
						className: "dso-list",
						ref: listRef,
						children: rows.map((row, index) => {
							if (row.type === "day") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", {
								className: "dso-dayHead",
								children: row.label
							}, `d${index}`);
							if (row.type === "question") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", {
								className: "dso-entry",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
									type: "button",
									className: row.item.seq === activeSeq ? "dso-row dso-rowActive" : "dso-row",
									disabled: jumpingSeq !== null,
									onClick: () => jumpTo(row.item.seq),
									title: row.item.text,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: "dso-dot dso-dotUser" }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "dso-text",
											children: row.item.text
										}),
										row.hasChildren && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
											className: "dso-chevron",
											width: "12",
											height: "12",
											viewBox: "0 0 16 16",
											fill: "none",
											"aria-hidden": "true",
											children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
												d: "M4 6l4 4 4-4",
												stroke: "currentColor",
												strokeWidth: "1.4",
												strokeLinecap: "round",
												strokeLinejoin: "round"
											})
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "dso-time",
											children: timeLabel(row.item.time)
										})
									]
								})
							}, `q${row.item.seq}`);
							if (row.type === "compaction") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", {
								className: "dso-entry",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
									type: "button",
									className: "dso-divider",
									onClick: () => jumpTo(row.item.seq),
									title: "跳转到压缩检查点",
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: "dso-dividerLine" }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: "上下文已压缩" }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: "dso-dividerLine" })
									]
								})
							}, `c${row.item.seq}`);
							const item = row.item;
							const seq = "seq" in item ? item.seq : null;
							const active = seq !== null && seq === activeSeq;
							const rowKey = "seq" in item ? `a${item.seq}` : `p${item.key}`;
							return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", {
								className: "dso-entry",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
									type: "button",
									className: active ? "dso-row dso-rowSub dso-rowActive" : "dso-row dso-rowSub",
									disabled: jumpingSeq !== null,
									onClick: () => {
										if (seq !== null) jumpTo(seq);
									},
									title: item.text,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: "dso-dot dso-dotAssistant" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dso-text",
										children: item.text
									})]
								})
							}, rowKey);
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("footer", {
						className: "dso-footer",
						children: footerText
					})
				]
			})] });
		}
		//#endregion
		//#region src/client/styles.ts
		/**
		* 插件样式：全部使用 dsh 设计系统 token（--dsw-*），跟随深浅主题。
		* 类名前缀 dso-（dsh-chat-outline），避免与 shell 样式冲突。
		*/
		const PANEL_CSS = `
.dso-strip {
  position: fixed;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 35;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  width: 32px;
  height: 96px;
  padding: 12px 0;
  border: 1px solid var(--dsw-alias-border-l2-darkmode-thin);
  border-radius: 14px;
  background: var(--dsw-alias-button-floating-fill);
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  box-shadow: var(--dsw-shadow-lv2);
  transition: opacity 160ms ease, background 160ms ease, color 160ms ease,
    border-color 160ms ease, transform 160ms ease;
}
.dso-strip:hover {
  background: var(--dsw-alias-button-floating-hover);
  border-color: var(--dsw-alias-border-l3);
  color: var(--dsw-alias-label-primary);
  transform: translateY(-50%) translateX(-3px);
}
.dso-stripHidden {
  opacity: 0;
  pointer-events: none;
}
.dso-stripLabel {
  writing-mode: vertical-rl;
  font: var(--dsw-font-xs-13);
  letter-spacing: 3px;
  user-select: none;
}

.dso-panel {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  width: 304px;
  z-index: 35;
  display: flex;
  flex-direction: column;
  background: var(--dsw-alias-bg-base);
  border-left: 1px solid var(--dsw-alias-border-l2);
  box-shadow: var(--dsw-shadow-lv3);
  transform: translateX(102%);
  transition: transform 220ms cubic-bezier(0.2, 0, 0, 1);
  pointer-events: none;
  visibility: hidden;
}
.dso-panelOpen {
  transform: translateX(0);
  pointer-events: auto;
  visibility: visible;
}
@media (prefers-reduced-motion: reduce) {
  .dso-panel { transition: none; }
  .dso-strip { transition: none; }
}

.dso-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 12px 10px 16px;
  border-bottom: 1px solid var(--dsw-alias-separator-primary);
  flex: none;
}
.dso-headerTitle {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}
.dso-title {
  font: var(--dsw-font-s-strong-14);
  color: var(--dsw-alias-label-primary);
  white-space: nowrap;
}
.dso-count {
  font: var(--dsw-font-xs-13);
  color: var(--dsw-alias-label-caption);
  white-space: nowrap;
}
.dso-headerActions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: none;
}
.dso-iconBtn {
  width: 26px;
  height: 26px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  padding: 0;
}
.dso-iconBtn:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.dso-iconBtnActive {
  color: var(--dsw-alias-brand-primary);
}

.dso-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px 6px;
  margin: 0;
  list-style: none;
  overscroll-behavior: contain;
}
.dso-list::-webkit-scrollbar { width: 8px; }
.dso-list::-webkit-scrollbar-thumb {
  background: var(--dsw-alias-scrollbar-bg-l2);
  border-radius: 4px;
}
.dso-list::-webkit-scrollbar-thumb:hover {
  background: var(--dsw-alias-scrollbar-hover-l2);
}
.dso-entry {
  margin: 1px 0;
}
.dso-row {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  padding: 5px 8px;
  border: none;
  border-radius: 8px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  color: var(--dsw-alias-label-secondary);
  font: var(--dsw-font-xs-13);
  line-height: 1.5;
}
.dso-row:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.dso-rowActive {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.dso-rowActive::before {
  content: '';
  position: absolute;
  left: 0;
  top: 7px;
  bottom: 7px;
  width: 2px;
  border-radius: 2px;
  background: var(--dsw-alias-brand-primary);
}
.dso-dot {
  flex: none;
  width: 6px;
  height: 6px;
  margin-top: 6px;
  border-radius: 50%;
  background: var(--dsw-alias-label-tertiary);
}
.dso-dotUser {
  background: var(--dsw-alias-brand-primary);
}
.dso-dotAssistant {
  background: transparent;
  border: 1px solid var(--dsw-alias-label-tertiary);
  width: 5px;
  height: 5px;
  margin-top: 7px;
}
/* 回答子层：缩进 + 次级色 */
.dso-rowSub {
  padding-left: 26px;
  color: var(--dsw-alias-label-secondary);
}
.dso-rowSub.dso-rowActive {
  color: var(--dsw-alias-label-primary);
}
/* 提问行装饰性箭头（指示有子项，点击仍跳转） */
.dso-chevron {
  flex: none;
  color: var(--dsw-alias-label-caption);
  margin-left: 6px;
}
.dso-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dso-time {
  flex: none;
  font: var(--dsw-font-xs-13);
  color: var(--dsw-alias-label-caption);
  margin-left: 8px;
}

/* 按天分组标题 */
.dso-dayHead {
  padding: 10px 10px 4px;
  font: var(--dsw-font-xs-13);
  color: var(--dsw-alias-label-caption);
  user-select: none;
  list-style: none;
}
.dso-dayHead:first-child {
  padding-top: 2px;
}

/* 压缩分隔标记 */
.dso-divider {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border: none;
  border-radius: 8px;
  background: transparent;
  cursor: pointer;
  font: var(--dsw-font-xs-13);
  color: var(--dsw-alias-label-caption);
}
.dso-divider:hover {
  color: var(--dsw-alias-label-secondary);
  background: var(--dsw-alias-interactive-bg-hover);
}
.dso-dividerLine {
  flex: 1;
  height: 1px;
  background: var(--dsw-alias-separator-primary);
}

/* 状态行（加载中 / 失败） */
.dso-status {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 24px;
  font: var(--dsw-font-xs-13);
  color: var(--dsw-alias-label-secondary);
  text-align: center;
}
.dso-retry {
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-button-floating-fill);
  color: var(--dsw-alias-label-primary);
  font: var(--dsw-font-xs-13);
  padding: 4px 14px;
  cursor: pointer;
}
.dso-retry:hover {
  background: var(--dsw-alias-button-floating-hover);
  border-color: var(--dsw-alias-border-l3);
}
.dso-row:disabled {
  opacity: 0.6;
  cursor: wait;
}

.dso-footer {
  flex: none;
  padding: 8px 16px 10px;
  border-top: 1px solid var(--dsw-alias-separator-primary);
  font: var(--dsw-font-xs-13);
  color: var(--dsw-alias-label-caption);
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 点击跳转后的消息行闪光提示 */
[data-chat-anchor-key].dso-flash {
  animation: dso-flash 900ms ease;
}
@keyframes dso-flash {
  0% { box-shadow: inset 0 0 0 2px var(--dsw-alias-brand-primary); border-radius: 8px; }
  100% { box-shadow: inset 0 0 0 2px transparent; border-radius: 8px; }
}
/* 跳转时给锚点行留出顶部间距（不影响 shell 自身的 scrollTop 读写） */
[data-chat-anchor-key] {
  scroll-margin-top: 28px;
}
`;
		//#endregion
		//#region src/client/index.ts
		const inject = [
			"slots",
			"connection",
			"sessions"
		];
		function apply(ctx) {
			if (ctx.connection && ctx.sessions) setRuntime({
				api: ctx.connection.api,
				loadOlder: async (sessionId) => {
					const binding = ctx.sessions?.binding(sessionId);
					if (!binding?.session) return false;
					await binding.session.loadOlder();
					return true;
				}
			});
			ctx.effect(() => {
				const style = document.createElement("style");
				style.dataset.plugin = "@dsh-external/dsh-chat-outline";
				style.dataset.pluginCss = "@dsh-external/dsh-chat-outline/panel.css";
				style.textContent = PANEL_CSS;
				document.head.appendChild(style);
				return () => style.remove();
			}, "dsh-chat-outline: styles");
			ctx.effect(() => ctx.slots.inject("details", () => ctx.slots.register({
				name: "details",
				priority: -1,
				registrant: "dsh-chat-outline"
			}, OutlinePanel)), "dsh-chat-outline: details registration");
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map