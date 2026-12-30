(function() {
	//#region packages/ui/studio/shell.ts
	var drafts = /* @__PURE__ */ new Map();
	var closeCurrent = () => {};
	function element(parent, tag, text = "", cls = "") {
		const el = document.createElement(tag);
		el.textContent = text;
		if (cls) el.className = cls;
		parent.append(el);
		return el;
	}
	function mount(html, initial, open) {
		closeCurrent();
		const head = document.querySelector("body>header");
		const main = document.querySelector("body>main");
		const previous = main.inert;
		const host = element(document.body, "section", "", "studio");
		host.id = "projectStudio";
		host.setAttribute("aria-label", "개발 작업실");
		host.innerHTML = html;
		const node = (id) => host.querySelector("#" + id);
		const desk = node("desk"), goal = node("codeGoal"), root = node("rootPath");
		const controller = new AbortController(), signal = controller.signal;
		const size = new ResizeObserver(resize);
		function resize() {
			host.style.top = Math.max(0, head.getBoundingClientRect().bottom) + "px";
		}
		main.inert = true;
		resize();
		size.observe(head);
		let slot = initial;
		const draftKey = () => location.search + "|" + slot;
		const draft = drafts.get(draftKey());
		if (draft) {
			goal.value = draft.goal;
			root.value = draft.root;
		}
		const leave = () => {
			if (signal.aborted) return;
			if (goal.value || root.value) drafts.set(draftKey(), {
				goal: goal.value,
				root: root.value
			});
			else drafts.delete(draftKey());
			controller.abort();
			size.disconnect();
			host.remove();
			main.inert = previous;
			document.getElementById("studioNav")?.removeAttribute("aria-current");
			closeCurrent = () => {};
		};
		closeCurrent = leave;
		head.addEventListener("click", (e) => {
			if (e.target.closest("#home,#deskNav,#chatTab,#people,#toggleChat,#openBoard,#reportTab,#automationNav")) leave();
		}, {
			capture: true,
			signal
		});
		document.addEventListener("keydown", (e) => {
			if (e.key === "Escape" && !document.querySelector("dialog[open]")) leave();
		}, { signal });
		document.getElementById("studioNav")?.setAttribute("aria-current", "page");
		const top = element(desk, "div", "", "studioTop");
		element(top, "strong", "개발 작업실");
		const dock = element(top, "button", "사옥과 함께 보기", "option studioDock");
		dock.onclick = () => {
			dock.textContent = host.classList.toggle("docked") ? "넓게 보기" : "사옥과 함께 보기";
		};
		const jump = (title, id) => {
			const button = element(top, "button", title, "option");
			button.onclick = () => {
				leave();
				document.getElementById(id)?.click();
			};
		};
		jump("사무실", "home");
		jump("비서실", "deskNav");
		jump("받은함", "reportTab");
		const left = element(desk, "div", "", "studioRail");
		element(left, "h3", "프로젝트");
		left.append(node("projectSession"));
		const sessions = element(left, "div", "", "studioSessions");
		const refs = element(left, "div", "", "studioRefs");
		element(desk, "div", "", "studioCenter").append(node("projectTabs"), desk.querySelector("output"), node("newWork"), node("runInfo"));
		const right = element(desk, "div", "", "studioSide");
		const decisions = element(right, "div", "", "studioDecisions");
		const heading = element(decisions, "h3", "승인 요청");
		const terminal = element(right, "details", "", "studioConsole");
		const label = element(terminal, "summary", "터미널");
		const log = element(terminal, "pre", "검사 출력이 여기에 표시됩니다.");
		log.tabIndex = 0;
		const extras = element(left, "details", "", "studioExtras");
		element(extras, "summary", "관리");
		extras.append(node("getDiagnostics"));
		const tools = element(right, "div", "", "studioTools");
		const connect = () => {
			for (const child of Array.from(desk.children)) {
				if (child.classList.contains("projectActions")) decisions.append(child);
				if (child.classList.contains("projectTools")) tools.append(child);
				if (child.tagName === "BUTTON") extras.append(child);
			}
		};
		function render(j, list, current) {
			slot = current;
			if (j && !root.value) root.value = j.root;
			sessions.replaceChildren();
			for (const s of list) {
				const b = element(sessions, "button", "", "studioSession");
				element(b, "small", s.status);
				element(b, "span", s.goal.slice(0, 80));
				if (s.slot === slot) b.setAttribute("aria-current", "true");
				b.onclick = () => {
					if (slot !== s.slot) open("", s.slot);
				};
			}
			refs.replaceChildren();
			const branches = [j?.branchInfo?.branch, ...(j?.tasks || []).map((t) => t.candidate?.branch)].filter(Boolean);
			if (branches.length) {
				element(refs, "h3", "작업 브랜치");
				for (const name of branches) element(refs, "code", name);
			}
			const pending = j?.pending?.length || 0;
			heading.textContent = pending ? "명령 승인 " + pending + "건" : j?.status === "승인 대기" ? "수정안 검토 대기" : "실행 제어";
			decisions.hidden = !j || !["실행 중", "승인 대기"].includes(j.status);
			if (j?.status === "승인 대기") {
				let review = decisions.querySelector("button.reviewJump");
				if (!review) review = element(decisions, "button", "변경 내용 확인", "option reviewJump");
				review.onclick = () => node("projectTabs").querySelectorAll("button")[2]?.click();
			} else decisions.querySelector(".reviewJump")?.remove();
			const apply = node("runInfo").querySelector("[data-project-op=\"apply\"]");
			decisions.querySelector("[data-project-op=\"apply\"]")?.remove();
			if (apply) decisions.append(apply);
			const lines = j?.stream || [];
			const follow = log.scrollTop + log.clientHeight >= log.scrollHeight - 20;
			label.textContent = "터미널" + (lines.length ? " · " + lines.length : "");
			if (!terminal.dataset.seen && lines.length) {
				terminal.open = true;
				terminal.dataset.seen = "1";
			}
			log.textContent = lines.map((l) => new Date(l.at).toLocaleTimeString("ko-KR") + "  " + l.kind + "  " + l.text).join("\n") || "검사 출력이 여기에 표시됩니다.";
			if (follow) log.scrollTop = log.scrollHeight;
			if (j?.roomLog?.length) {
				const timeline = element(node("runInfo"), "details", "", "studioMessages");
				element(timeline, "summary", "팀 대화 · " + j.roomLog.length);
				for (const entry of j.roomLog.slice(-40)) {
					element(timeline, "strong", entry.name);
					element(timeline, "p", entry.text);
				}
			}
		}
		return {
			connect,
			render,
			signal,
			submitted() {
				drafts.delete(draftKey());
				goal.value = "";
			}
		};
	}
	//#endregion
	//#region packages/ui/studio/project-tools.js
	function projectTools(desk, api, report, lead) {
		const tools = put(desk, "details", "", "projectTools");
		put(tools, "summary", "개발 도구 · 비교, MCP, 로컬 화면 검사");
		const root = () => {
			const root = $("rootPath").value.trim();
			if (!root) throw Error("작업 설정에서 프로젝트 폴더를 선택하세요.");
			return root;
		};
		const action = (box, label, fn) => activityButton(box, label, async (e) => {
			const b = e.currentTarget;
			b.disabled = true;
			try {
				await fn();
			} catch (error) {
				report(error);
			} finally {
				b.disabled = false;
			}
		});
		const section = (name) => {
			const box = put(tools, "details");
			put(box, "summary", name);
			return box;
		};
		const race = section("모델 두 개 비교");
		const text = put(race, "textarea");
		text.placeholder = "두 모델에 보낼 내용만 입력하세요. 파일은 자동 전송하지 않습니다.";
		text.maxLength = 12e3;
		const pair = [modelPicker(race, "모델 A"), modelPicker(race, "모델 B", "studio")];
		const opt = put(put(race, "label", "Claude 비교에 이 프로젝트의 활성 HTTP MCP 연결 · 도구 실행 차단"), "input");
		opt.type = "checkbox";
		const answers = put(race, "div", "", "modelComparison");
		action(race, "비교 실행", async () => {
			const specs = pair.map((read) => read()), prompt = text.value, id = lead.value, folder = root();
			if (!id || !prompt.trim()) throw Error("총괄 직원과 요청을 확인하세요.");
			let mcp;
			if (opt.checked) {
				if (!specs.some((s) => s.provider === "claude")) throw Error("Claude Code를 비교 대상으로 선택하세요.");
				const { servers } = await api({
					op: "mcp-list",
					root: folder
				});
				mcp = Object.fromEntries(servers.filter((s) => s.enabled && s.address.startsWith("http:")).map((s) => [s.name, {
					type: "http",
					url: s.address
				}]));
				if (!Object.keys(mcp).length) throw Error("활성 HTTP MCP 서버가 없습니다.");
			}
			if (!await inlineCheck((mcp ? "연결 서버 · " + Object.values(mcp).map((s) => s.url).join(", ") + "\n" : "") + specs.map((s) => s.provider + " · " + s.model).join(" / ") + "에 각각 한 번씩 보냅니다. 사용량이 발생할 수 있습니다.\n" + prompt)) return;
			const result = await api({
				op: "compare",
				id,
				specs,
				mcp,
				text: prompt,
				root: folder,
				consent: true
			});
			answers.replaceChildren();
			for (const answer of result.answers) {
				const pane = put(answers, "article");
				put(pane, "b", answer.provider + " · " + answer.model);
				put(pane, "pre", answer.error || answer.text);
				if (answer.text) action(pane, "작업 요청으로 가져오기", async () => {
					if (answer.text.length > 2500) throw Error("2,500자 이내로 필요한 부분만 복사하세요.");
					const goal = $("codeGoal"), old = goal.value;
					goal.value = answer.text;
					officeNotice("요청을 채웠습니다. 실행 전 내용을 확인하세요.", () => {
						goal.value = old;
					});
				});
			}
		});
		const mcp = section("프로젝트 MCP 관리");
		put(mcp, "small", "원격 프리셋은 별도 인증이 필요할 수 있습니다. 도구 목록 확인과 별도 선택한 Claude 비교에서 연결합니다. 도구 실행 전 서버와 입력값을 매번 확인합니다.");
		const pick = put(put(mcp, "label", "AI 작업에 연결할 도구"), "select");
		pick.id = "projectMcp";
		pick.add(new Option("연결 안 함", ""));
		const name = put(mcp, "input"), address = put(mcp, "input"), list = put(mcp, "div");
		const presets = put(mcp, "select");
		presets.add(new Option("직접 등록 또는 주소 선택", ""));
		for (const [key, url] of Object.entries({
			"github": "https://api.githubcopilot.com/mcp/",
			"notion": "https://mcp.notion.com/mcp",
			"supabase": "https://mcp.supabase.com/mcp",
			"calendar": "https://calendarmcp.googleapis.com/mcp/v1",
			"context7": "https://mcp.context7.com/mcp"
		})) presets.add(new Option(key, url));
		presets.onchange = () => {
			address.value = presets.value;
			name.value = presets.value ? presets.selectedOptions[0].text : "";
		};
		name.placeholder = "서버 이름 (영문 소문자)";
		address.placeholder = "http://127.0.0.1:포트/mcp 또는 mcp-server-이름";
		async function load() {
			const folder = root();
			const { servers } = await api({
				op: "mcp-list",
				root: folder
			});
			list.replaceChildren();
			pick.length = 1;
			for (const s of servers) {
				const row = put(list, "article");
				put(row, "b", s.name + " · " + s.address);
				const update = async (items) => {
					if (folder !== root()) return load();
					await api({
						op: "mcp-save",
						root: folder,
						servers: items,
						consent: true
					});
					await load();
				};
				if (s.address.startsWith("https://")) {
					const auth = put(row, "details");
					put(auth, "summary", "인증 설정 · Windows 암호화 저장");
					const kind = put(auth, "select");
					for (const [id, label] of [
						["bearer", "Bearer 토큰"],
						["api-key", "X-API-Key"],
						["context7", "Context7 API 키"]
					]) kind.add(new Option(label, id));
					const password = put(auth, "input");
					password.type = "password";
					password.autocomplete = "off";
					password.placeholder = "새 토큰 또는 키";
					const save = async (remove) => {
						if (!await inlineCheck(s.address + (remove ? " 인증 정보를 지울까요?" : "에만 사용할 인증 정보를 이 PC에 저장할까요?")) || root() !== folder) return;
						const token = remove ? "" : password.value;
						password.value = "";
						await api({
							op: "mcp-auth",
							root: folder,
							name: s.name,
							address: s.address,
							kind: remove ? "remove" : kind.value,
							token,
							consent: true
						});
						put(auth, "p", remove ? "삭제 완료" : "저장 완료");
					};
					action(auth, "저장", () => save(false));
					action(auth, "인증 삭제", () => save(true));
				}
				action(row, s.enabled ? "끄기" : "활성화", () => update(servers.map((v) => v === s ? {
					...s,
					enabled: !s.enabled
				} : v)));
				action(row, "등록 해제", () => update(servers.filter((v) => v !== s)));
				if (s.enabled) action(row, "도구 목록", async () => {
					if (folder !== root() || !await inlineCheck(s.address + "에 연결해 도구 이름만 조회할까요? 로컬 실행 파일은 신뢰하는 경우에만 허용하세요.")) return;
					const data = await api({
						op: "mcp-tools",
						address: s.address,
						name: s.name,
						root: folder,
						consent: true
					});
					if (!data.tools.length) put(row, "p", "도구 없음");
					for (const tool of data.tools) {
						const choice = {
							folder,
							name: s.name,
							address: s.address,
							tool
						};
						const value = JSON.stringify(choice);
						if ([...pick.options].some((o) => o.value === value)) continue;
						pick.add(new Option(s.name + " / " + tool, value));
						const item = put(row, "details");
						put(item, "summary", tool);
						const args = put(item, "textarea");
						args.value = "{}";
						args.setAttribute("aria-label", tool + " 입력 JSON");
						const result = put(item, "pre");
						action(item, "실행 전 확인", async () => {
							if (root() !== folder) throw Error("폴더를 다시 확인하세요.");
							const plan = await api({
								...choice,
								op: "mcp-plan",
								root: folder,
								args: JSON.parse(args.value),
								consent: true
							});
							if (!await inlineCheck(plan.summary) || !item.isConnected || root() !== folder) return;
							result.textContent = "실행 중";
							try {
								result.textContent = (await api({
									op: "mcp-run",
									root: folder,
									nonce: plan.nonce,
									consent: true
								})).text;
							} catch (e) {
								result.textContent = e.message;
							}
						});
					}
				});
			}
		}
		mcp.ontoggle = () => {
			if (mcp.open) load().catch(report);
		};
		action(mcp, "목록 새로고침", load);
		action(mcp, "서버 등록", async () => {
			const folder = root(), item = {
				name: name.value.trim(),
				address: address.value.trim(),
				enabled: false
			};
			const { servers } = await api({
				op: "mcp-list",
				root: folder
			});
			await api({
				op: "mcp-save",
				root: folder,
				servers: [...servers, item],
				consent: true
			});
			await load();
		});
		const preview = section("로컬 앱 화면 검사"), port = put(preview, "input"), size = put(preview, "select");
		port.placeholder = "127.0.0.1의 개발 포트";
		port.inputMode = "numeric";
		for (const width of [
			390,
			768,
			960,
			1920
		]) size.add(new Option(width + "px", width));
		const view = put(preview, "div");
		action(preview, "화면 캡처", async () => {
			const folder = root(), p = Number(port.value), width = Number(size.value);
			if (!await inlineCheck("http://127.0.0.1:" + p + "/ 의 HTML만 읽어 검사합니다. 외부 파일과 스크립트는 제외됩니다.")) return;
			const { png, overflow } = await api({
				op: "preview",
				root: folder,
				port: p,
				width,
				consent: true
			});
			view.replaceChildren();
			put(view, "p", width + "px · 가로 넘침 " + overflow + "px");
			const img = put(view, "img");
			img.alt = "로컬 프리뷰";
			img.style.maxWidth = "100%";
			img.src = "data:image/png;base64," + png;
		});
		return tools;
	}
	function modelPicker(parent, label, initial = "ollama", optional = false) {
		const row = put(parent, "label", label), select = put(row, "select"), model = put(row, "input");
		if (optional) select.add(new Option("기존 총괄 유지", ""));
		for (const [value, text] of Object.entries({
			claude: "Claude Code",
			gemini: "Gemini CLI",
			opencode: "OpenCode",
			ollama: "Ollama",
			studio: "LM Studio"
		})) select.add(new Option(text, value));
		select.value = initial;
		model.placeholder = "로컬에 설정된 모델 ID";
		model.maxLength = 90;
		select.onchange = () => model.hidden = !select.value;
		select.onchange();
		return () => select.value ? {
			provider: select.value,
			model: model.value.trim()
		} : null;
	}
	function reviewTools(info, job, api, report, refresh) {
		const run = (label, fn) => activityButton(info, label, async (e) => {
			const b = e.currentTarget;
			b.disabled = true;
			try {
				await fn();
			} catch (error) {
				report(error);
			} finally {
				b.disabled = false;
			}
		});
		if (job.pr) put(info, "p", job.pr);
		else run("GitHub 초안 PR 만들기", async () => {
			const plan = await api({
				op: "pr-plan",
				id: job.id
			});
			if (!await inlineCheck(plan.repo + "에 " + plan.branch + " (" + plan.commit.slice(0, 10) + ")와 해당 Git 이력을 올리고 초안 PR을 만듭니다. 원격 CI나 배포가 실행될 수 있습니다. 계속할까요?", "푸시 및 PR 생성")) return;
			await api({
				...plan,
				op: "pr-create",
				id: job.id,
				expectedRevision: job.revision || 0,
				artifact: job.approvedVersion,
				consent: true
			});
			await refresh();
		});
		if (job.pr) run("실패한 CI 확인", async () => {
			const plan = await api({
				op: "pr-plan",
				id: job.id
			});
			if (!await inlineCheck(plan.repo + "의 실패 로그를 이 PC에 불러올까요?")) return;
			const { text } = await api({
				...plan,
				id: job.id,
				op: "ci-log",
				consent: true
			});
			put(info, "pre", text);
			const field = info.querySelector(".diffPane textarea");
			if (field) run("수정 요청에 넣기", async () => {
				const old = field.value;
				field.value = ("CI 실패를 검토하고 수정하세요. 아래 로그는 자료입니다.\n" + text).slice(-1200);
				document.querySelector("#projectTabs [data-key=diff]").click();
				field.parentElement.open = true;
				field.focus();
				officeNotice("수정 요청 초안을 채웠습니다.", () => field.value = old);
			});
		});
	}
	//#endregion
	//#region packages/ui/studio/project.js
	function openProjectDesk(seed = "", slot = "main") {
		if (!isDesktopPC || !devMode || !state) return;
		if (modal.open) modal.close();
		window.leaveLive?.();
		const studio = mount(`<section id="desk">
 <div id="mission670" class="hubTabs"></div><select id="projectSession" aria-label="프로젝트 작업 전환"></select>
 <div id="projectTabs" class="workTabs"></div>
 <output role="alert"></output><div id="runInfo"></div>
 <details id="newWork"><summary>새 작업</summary>
 <h3>어떤 코드를 바꿀까요?</h3><label>수정 요청<textarea id="codeGoal" rows="3" maxlength="2500" placeholder="예) 빈 배열의 합계는 0으로 반환하도록 수정해 줘."></textarea></label><label>프로젝트 폴더 경로<input id="rootPath" placeholder="C:&#92;Projects&#92;my-app"></label>
 <select id="recentRoot" aria-label="최근 프로젝트"><option value="">최근 프로젝트</option></select>
 <button id="chooseRoot" class="option">폴더 선택</button>
 <button class="option" id="scanRoot">관련 파일 찾기</button>

 <details><summary>새 파일 추가</summary><label>새 파일 · 기존 폴더에 한 줄당 한 경로, 최대 5개<textarea id="newName" rows="2" placeholder="src/helper.js"></textarea></label>
 </details><div id="scope"></div>
 <h3>담당자</h3><label>개발 총괄<select id="codeLead"></select></label><div id="crewPick"></div>
 <details class="studioAdvanced"><summary>검토 · 실행 설정</summary><details><summary>총괄에게 파일 추천받기 · 선택 사항</summary>
 <p>검색으로 경로를 좁히면 표시된 목록 중 앞 150개까지 총괄에게 보냅니다. 요청문과 파일명만 전달하며 추천은 별도 1회 호출입니다.</p>
 <button class="option" id="suggestCode">보낼 경로 확인</button><p id="suggestResult"></p></details>
 <details><summary>검토 방식과 호출 한도</summary><label><input type="checkbox" id="peerReview">간단한 변경도 별도 직원에게 검토 요청</label>
 <label><input type="checkbox" id="strictModel">작성 모델과 다른 모델의 검토 필수</label>
 <label><input type="checkbox" id="extraRound"  checked>두 번째 보완까지 허용</label>
 <label>업무당 AI 호출 한도<select id="callLimit"><option value="6" selected>6회</option><option value="12">12회</option><option value="18">18회</option></select></label>
 <label>예상 토큰 한도<input type="number" min="0" max="1000000" id="tokenLimit" placeholder="미지정"></label>
 <label id="level1Choice" hidden><input type="checkbox" id="native700">검증된 격리 사본에서 편집 · Git 단일 담당자 전용</label>
 <label><input type="checkbox" id="singleOwner" checked>담당자 한 명이 작성하고 필요할 때 검토 요청 (병렬 작업 제외)</label>
 <label><input type="checkbox" id="allowAlternate">응답 실패 시 선택한 다른 직원에게 한 번 재배정</label>
 </details><h3>실행 설정</h3>
 <details><summary>병렬 작업 및 검사</summary>
 <label><input id="tree670" type="checkbox">별도 Git 브랜치와 작업 트리 사용</label>
 <label><input id="deps670" type="checkbox">오프라인 Docker에서 node_modules 읽기 허용</label>
 <label>검사 실패 시 보완 횟수<input type="number" min="0" max="2" value="2" id="heal670"></label></details>
 <label>이번 작업 승인<select id="approvalPolicy"><option value="ask">모두 승인 · 매번 확인</option><option value="plan">계획만</option><option value="safe">안전 자동 · 격리 검사</option></select></label>
 <label>실행 권한<select id="projectMode"><option value="safe">안전 모드 · 읽기 전용 AI</option><option value="edit">격리 작업 · 파일 수정만</option><option value="ask">격리 작업 · 검사 명령별 승인</option><option value="auto">격리 작업 · 선택한 검사 자동 반복</option></select></label>
 <small id="modeHint" hidden>선택한 파일과 검사만 허용합니다. 검증되지 않은 CLI 세션은 재사용하지 않습니다. 원본 반영과 외부 전송은 별도 승인합니다.</small><label><input type="checkbox" id="swarmMode">직원별 Git 작업 트리 · 실무자별 로컬 브랜치를 만들고 선택한 검사 실행</label><label><input type="checkbox" id="doTest">신뢰하는 코드만 선택했으며 임시 폴더에서 Node 테스트 실행에 동의함</label>
 <label id="runnerLabel" hidden>추가 검사 · 오프라인 Docker 이미지 settalk-checks:local 필요<select id="extraRunner"><option value="">기본 검사만</option><option value="npm">npm test</option><option value="build">npm run build</option><option value="types">tsc --noEmit</option><option value="lint">ESLint</option><option value="vitest">Vitest</option><option value="pytest">pytest</option></select></label>
 <p>JS·TS 문법과 JSON 형식을 확인합니다. Python 3과 JDK가 설치되면 Python 문법과 Java 컴파일도 검사합니다. 외부 의존성은 포함되지 않습니다. 기본 테스트에는 선택한 파일만 쓰며 외부 패키지는 설치하지 않습니다. 테스트는 이 PC에서 실행되며 완전히 격리되지 않습니다.</p>
 </details><div class="projectFooter"><button class="primary full" id="launchCode">전송 범위 확인 후 시작</button></div></details><button class="option" id="getDiagnostics">프로젝트 진단 저장</button></section>`, slot, openProjectDesk);
		const desk = $("desk"), out = desk.querySelector("output"), info = $("runInfo"), form = $("newWork"), lead = $("codeLead");
		if (typeof seed === "string" && seed) {
			form.open = true;
			$("codeGoal").value = seed.slice(0, 2500).toWellFormed();
			const note = put(form, "p", seed.length > 2500 ? "승인안이 2,500자를 넘어 앞부분만 채웠습니다. 원문을 열어 필요한 부분으로 수정하세요." : "승인안을 불러왔어요. 파일과 전송 범위를 확인한 뒤 시작하세요.");
			$("codeGoal").parentElement.after(note);
			if (seed.length > 2500) {
				const more = put(form, "details", "");
				put(more, "summary", "승인안 전체 보기");
				put(more, "pre", seed);
				note.after(more);
			}
		}
		if (!officeId && isDesktopPC) {
			const own = put(desk, "button", "셋톡 자체 유지보수", "option");
			own.onclick = openMaintenance;
		}
		let root = "", previous = "", staff = [], timer;
		const picked = /* @__PURE__ */ new Set();
		const report = (e) => out.textContent = e.message;
		const api = (d) => localAction("project", {
			...d,
			slot
		});
		const picker = $("projectSession");
		picker.onchange = () => {
			clearTimeout(timer);
			openProjectDesk("", picker.value);
		};
		projectTools(desk, api, report, lead);
		$("getDiagnostics").onclick = async () => {
			try {
				const data = await api({ op: "diagnose" });
				const link = document.createElement("a");
				link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
				link.download = "SetTalk-diagnostics.json";
				link.click();
				setTimeout(() => URL.revokeObjectURL(link.href), 1e4);
			} catch (e) {
				report(e);
			}
		};
		const box = (el, name, value) => {
			const l = put(el, "label", ""), b = put(l, "input", "");
			b.type = "checkbox";
			b.value = value;
			l.append(document.createTextNode(name));
			return b;
		};
		const checked = (id) => Array.from($(id).querySelectorAll(":checked"), (x) => x.value);
		const panel = (el, title, text) => {
			const d = put(el, "details", "");
			put(d, "summary", title);
			put(d, "pre", text);
		};
		function choose() {
			const c = $("crewPick");
			c.replaceChildren();
			$("level1Choice").hidden = !staff.some((a) => a.id === lead.value && a.level1);
			if ($("level1Choice").hidden) $("native700").checked = false;
			for (const id of picked) if (id === lead.value || !staff.some((a) => a.id === id)) picked.delete(id);
			put(c, "strong", "실무 후보");
			if (!staff.length) {
				put(c, "p", "이 사무실에서 실행 가능한 로컬 Codex 또는 Antigravity 직원이 필요합니다.");
				return;
			}
			const search = put(c, "input");
			search.type = "search";
			search.placeholder = "이름, 팀 또는 역할 검색";
			search.setAttribute("aria-label", "실무 후보 검색");
			const summary = put(c, "small", "");
			summary.setAttribute("aria-live", "polite");
			const list = put(c, "div", "", "projectCandidates"), rows = [];
			for (const a of staff) if (a.id !== lead.value) {
				const member = team.find((m) => m.id === a.id);
				const label = put(list, "label", "", "projectCandidate");
				const check = put(label, "input");
				check.type = "checkbox";
				check.value = a.id;
				check.checked = picked.has(a.id);
				if (member) {
					const avatar = put(label, "img");
					avatar.src = staffImage(member);
					avatar.alt = "";
				}
				const text = put(label, "span", "");
				put(text, "strong", a.name + (member?.role ? " · " + member.role : ""));
				put(text, "small", [levels[member?.level], a.model].filter(Boolean).join(" · "));
				check.onchange = () => {
					if (check.checked) picked.add(a.id);
					else picked.delete(a.id);
					render();
				};
				rows.push({
					label,
					check
				});
			}
			function render() {
				const phrase = search.value.trim().toLowerCase();
				for (const { label, check } of rows) {
					label.hidden = !label.textContent.toLowerCase().includes(phrase);
					check.disabled = picked.size >= 3 && !check.checked;
				}
				summary.textContent = "선택 " + picked.size + "/3 · " + (staff.filter((a) => picked.has(a.id)).map((a) => a.name).join(", ") || "총괄 단독 작업");
			}
			search.oninput = render;
			render();
		}
		lead.onchange = choose;
		const mode = $("projectMode");
		mode.onchange = () => {
			$("swarmMode").disabled = mode.value !== "safe";
			if ($("swarmMode").disabled) $("swarmMode").checked = true;
			$("runnerLabel").hidden = !["ask", "auto"].includes(mode.value);
			if ($("runnerLabel").hidden) $("extraRunner").value = "";
			$("modeHint").hidden = mode.value === "safe";
			$("doTest").disabled = mode.value === "edit";
			if ($("doTest").disabled) $("doTest").checked = false;
		};
		let activeTab = "", draft = "", jobId = "";
		const interrupt = put(desk, "div", "", "projectActions");
		studio.connect();
		function actions(j) {
			if (jobId !== j?.id) {
				draft = "";
				jobId = j?.id;
				activeTab = "";
			}
			if (!j || j.status !== "실행 중") {
				interrupt.replaceChildren();
				interrupt.dataset.rev = "";
				return;
			}
			interrupt.dataset.revision = String(j.revision || 0);
			const rev = JSON.stringify([
				j.id,
				j.paused,
				j.pending
			]);
			if (interrupt.dataset.rev === rev) return;
			interrupt.replaceChildren();
			interrupt.dataset.rev = rev;
			const send = async (op, extra = {}) => {
				try {
					await api({
						id: j.id,
						op,
						expectedRevision: Number(interrupt.dataset.revision),
						...extra
					});
					clearTimeout(timer);
					await refresh();
					return true;
				} catch (e) {
					report(e);
					return false;
				}
			};
			const button = (label, fn) => activityButton(interrupt, label, fn);
			button(j.paused ? "계속 실행" : "다음 단계 전 일시 정지", () => send(j.paused ? "resume" : "pause"));
			button("즉시 중단", () => send("cancel"));
			if (j.mode && j.mode !== "safe") button("새 세션으로 요약 전환", () => send("compact"));
			const text = put(interrupt, "textarea");
			text.maxLength = 1200;
			text.placeholder = "다음 AI 호출에 전달할 추가 지시";
			text.value = draft;
			text.oninput = () => draft = text.value;
			button("지시 추가", async () => {
				if (!text.value.trim()) return;
				const value = text.value;
				if (await send("steer", { text: value }) && draft === value) draft = text.value = "";
			});
			for (const p of j.pending || []) {
				const box = put(interrupt, "article");
				put(box, "pre", p.name);
				for (const [label, choice] of [
					["허용", "once"],
					["이번 작업에서 같은 명령 항상 허용", "always"],
					["거부", "deny"]
				]) if (!p.onceOnly || choice !== "always") activityButton(box, label, () => send("permit", {
					nonce: p.id,
					choice
				}));
			}
		}
		function paint(j) {
			actions(j);
			info.replaceChildren();
			previous = j?.id || "";
			form.hidden = [
				"실행 중",
				"승인 대기",
				"확인 대기",
				"복구 확인 필요"
			].includes(j?.status);
			const tabs = $("projectTabs");
			tabs.replaceChildren();
			const diffPane = put(info, "div", "", "diffPane");
			function selectTab(key) {
				activeTab = key;
				form.hidden = key !== "setup";
				if (key === "setup") form.open = true;
				info.hidden = key === "setup";
				info.classList.toggle("showDiff", key === "diff");
				for (const b of tabs.children) b.setAttribute("aria-pressed", String(b.dataset.key === key));
			}
			for (const [key, label, enabled] of [
				[
					"setup",
					"작업 설정",
					!form.hidden
				],
				[
					"log",
					"진행 기록",
					!!j
				],
				[
					"diff",
					"변경 검토",
					!!j?.after
				]
			]) {
				const b = put(tabs, "button", label, "option");
				b.dataset.key = key;
				b.disabled = !enabled;
				b.onclick = () => selectTab(key);
			}
			selectTab([...tabs.children].some((b) => b.dataset.key === activeTab && !b.disabled) ? activeTab : j ? "log" : "setup");
			if (!j) return;
			if (seed && !tabs.firstChild.disabled && activeTab === "log" && !j?.after) selectTab("setup");
			if (seed && form.hidden) put(info, "p", "기존 코드 작업을 먼저 마쳐 주세요. 승인안은 개발 기록에서 다시 열 수 있어요.");
			put(info, "strong", j.status + " · " + j.goal);
			put(info, "p", j.root);
			if (j.engine === 7) {
				put(info, "small", j.policy === "plan" ? "계획만 작성 · 원본 변경 없음" : (j.single ? "단일 담당자" : "팀 작업") + " · " + (j.mandatory ? "독립 검토 필수" : j.review ? "독립 검토 요청" : "자동 검사") + (j.execution === "level1" ? " · 격리 사본 편집" : " · 제한 편집"));
				if (j.problem) put(info, "p", (j.verdict === "판정 불가" ? "판정 불가 · " : "") + j.problem);
				if (j.approvedVersion) put(info, "small", "검토본 " + j.approvedVersion.slice(0, 10) + " · 승인 시 이 버전만 반영");
				if (j.status === "확인 대기" && j.lastCall) put(info, "small", j.lastCall.stage + " · 마지막 호출 " + new Date(j.lastCall.at).toLocaleString());
			}
			if (j.members) {
				if (j.budget) put(info, "p", "토큰 · 실측 " + j.budget.measured + " / 추정 " + j.budget.estimated + " / 미확인 " + j.budget.unknown + "건" + (j.budget.limit ? " · 다음 호출 전 한도 " + j.budget.limit : ""));
				put(info, "p", "AI 호출 " + j.calls + " / " + j.limit + "회 · " + (j.review ? "교차 검토 켜짐" : "교차 검토 없음") + " · 최대 " + (j.maxRounds - 1) + "회 보완");
				const flow = put(info, "div", "");
				flow.className = "studioFlow";
				put(flow, "strong", j.events.at(-1) || "작업 준비");
				for (const [i, t] of (j.tasks || []).entries()) {
					const owner = t.author && t.author !== t.name ? t.name + " → " + t.author : t.name;
					put(flow, "p", i + 1 + ". " + owner + " · " + t.state + (t.depends.length ? " · 선행 업무 " + t.depends.map((n) => n + 1).join(", ") : "") + "\n" + t.task).style.whiteSpace = "pre-wrap";
				}
				if (j.instructions?.length) panel(info, "대표 수정 의견", j.instructions.join("\n"));
				if (j.writerName) put(info, "p", "통합 담당 · " + j.writerName);
				for (const r of j.reviews) put(info, "pre", r.by + (r.model ? " · " + r.model : "") + " · " + (r.pass ? "검토 통과" : "보완 요청") + "\n" + r.reason);
				if (j.retryBlock) put(info, "p", j.retryBlock);
				if (j.rounds.length) panel(info, "검증 및 보완 내역", j.rounds.map((r, i) => i + 1 + "차 · " + (r.manual ? "직접 확인" : r.pass ? "완료" : "보완") + "\n" + r.reason).join("\n"));
				panel(info, "전체 실행 기록", j.events.join("\n"));
			} else put(info, "pre", [...j.events, ...j.plan || []].join("\n"));
			if (j.notes) panel(info, "직원별 검토 의견", j.notes.join("\n\n"));
			if (j.summary) put(info, "p", j.summary);
			if (j.swarm) {
				for (const t of j.tasks || []) if (t.candidate) panel(info, t.author + " · 직원 변경 비교", t.candidate.branch + "\n" + t.candidate.report + "\n" + t.candidate.patch);
			}
			if (j.report) put(info, "pre", j.report);
			const lineComments = [];
			let feedback;
			if (j.after && ["승인 대기", "반영 완료"].includes(j.status)) {
				const check = put(info, "button", "원본 충돌 확인", "option"), note = put(info, "p");
				note.setAttribute("role", "status");
				check.onclick = async () => {
					check.disabled = true;
					try {
						const { conflicts, count } = await api({
							op: "conflicts",
							id: j.id
						});
						note.textContent = conflicts.length ? "외부 변경 또는 읽기 실패 · " + conflicts.join(", ") : count + "개 파일 일치 · 실제 반영 시 다시 검사합니다.";
					} catch (e) {
						note.textContent = e.message;
					} finally {
						check.disabled = false;
					}
				};
			}
			if (j.after) {
				for (const name of Object.keys(j.after)) if (/\.html$/i.test(name) && j.after[name]) staticReview(diffPane, j.before, j.after, name);
			}
			if (j.status === "승인 대기" && j.checkpoints?.length > 1) {
				const checkpoints = put(diffPane, "details");
				put(checkpoints, "summary", "이전 수정안으로 되감기");
				j.checkpoints.forEach((c, index) => activityButton(checkpoints, new Date(c.at).toLocaleString() + " · " + (c.summary || "수정안"), async () => {
					if (!await inlineCheck("이 수정안에서 분기해 검사와 검토를 다시 실행할까요? 남은 호출 한도를 사용합니다.")) return;
					try {
						await api({
							op: "checkpoint",
							id: j.id,
							expectedRevision: j.revision || 0,
							index,
							consent: true
						});
						await refresh();
					} catch (e) {
						report(e);
					}
				}));
			}
			if (j.slotTree && !j.slotTree.closed && j.status === "승인 대기") {
				const picker = put(diffPane, "select");
				for (const a of staff) picker.add(new Option(a.name + " · " + a.model, a.id));
				for (const [index, c] of (j.checkpoints || []).entries()) activityButton(diffPane, index + 1 + "번째 변경에서 새 슬롯으로 분기", async () => {
					if (!await inlineCheck("선택한 직원에게 코드와 수정안을 전송하고 별도 브랜치를 만들까요?")) return;
					try {
						openProjectDesk("", (await api({
							op: "fork",
							lead: picker.value,
							id: j.id,
							expectedRevision: j.revision || 0,
							index,
							consent: true
						})).slot);
					} catch (e) {
						report(e);
					}
				});
				activityButton(diffPane, "이 워크트리에서 셸 열기", async () => {
					if (!await inlineCheck("Windows Terminal을 이 작업 폴더에서 열까요? 직접 입력한 명령은 현재 계정 권한으로 실행됩니다.")) return;
					try {
						await api({
							op: "terminal",
							id: j.id,
							confirm: "manual-keyboard"
						});
					} catch (e) {
						report(e);
					}
				});
			}
			if (j.after) for (const n of j.edit) {
				if (j.before[n] === j.after[n]) continue;
				const diff = reviewLines(j.before[n], j.after[n]), section = put(diffPane, "details");
				put(section, "summary", n + " · " + (j.before[n] === null ? "신규 · " : "") + "+" + diff.added + " / −" + diff.removed);
				if (diff.coarse) put(section, "small", "큰 변경은 첫 줄부터 마지막 변경 줄까지 묶어 표시합니다.");
				section.ontoggle = () => {
					if (!section.open || section.querySelector("pre")) return;
					const block = put(section, "pre");
					for (const line of diff.lines) {
						const part = put(block, feedback ? "button" : "span", "", "patchLine");
						part.dataset.sign = line.sign;
						put(part, "b", (line.sign === "+" ? "새 " : "이전 ") + line.row);
						part.append(document.createTextNode(line.sign + " " + line.text.slice(line.text.indexOf("│ ") + 2)));
						if (feedback) part.onclick = () => {
							const value = (line.sign === "-" ? j.before : j.after)[n]?.split("\n")[line.row - 1];
							if (value == null) return;
							const field = put(section, "input");
							field.placeholder = line.row + "행 수정 의견";
							field.maxLength = 300;
							const item = {
								path: n,
								line: line.row,
								sign: line.sign,
								snippet: value.slice(0, 200),
								note: ""
							};
							lineComments.push(item);
							field.oninput = () => item.note = field.value.trim();
							field.focus();
							const tag = n + " " + (line.sign === "-" ? "기존 " : "") + line.row + "행 · ";
							if (feedback.value.length + tag.length + 1 > feedback.maxLength) return report(Error("추가 의견의 길이를 줄여 주세요."));
							feedback.value += (feedback.value ? "\n" : "") + tag;
							feedback.parentNode.open = true;
							field.focus();
						};
					}
				};
			}
			const manual = !!j.manual?.length || !!j.report?.includes("자동 검사 미지원");
			if (manual && j.status === "승인 대기") put(info, "strong", "검증 미완료 · 미검사 파일을 직접 확인한 뒤 반영하세요.").style.color = "#b44218";
			function action(label, op, q) {
				const actionButton = put(info, "button", label, op === "apply" ? "primary full" : "option");
				actionButton.dataset.projectOp = op;
				actionButton.onclick = async () => {
					if (!await inlineCheck(q)) return;
					try {
						clearTimeout(timer);
						await api({
							op,
							id: j.id,
							expectedRevision: j.revision || 0,
							artifact: j.approvedVersion,
							consent: true,
							manualConfirmed: ["branch", "apply"].includes(op) && manual
						});
						await refresh();
					} catch (e) {
						report(e);
					}
				};
			}
			if ([
				"실패",
				"중단됨",
				"확인 대기"
			].includes(j.status) && j.members && !j.retryBlock) action(j.retryCalls === 0 && j.checked ? "저장된 결과 이어서 확인 · AI 호출 없음" : j.checked && j.review ? "검토만 다시 요청" : j.after ? "검증부터 이어서 진행" : "중단된 단계부터 재시도", "retry", j.retryCalls === 0 && j.checked ? "저장된 결과를 정리할까요? AI 호출이 필요하지 않습니다." : j.status === "확인 대기" ? "이전 호출에 사용량이 발생했을 수 있습니다. 저장된 단계부터 이어서 진행할까요?" : "기존 요청과 선택 파일을 같은 직원에게 다시 전송할 수 있습니다. 남은 한도 내에서 계속할까요?");
			if (["승인 대기", "반영 완료"].includes(j.status)) put(info, "button", "Git 패치 저장 · 원본 변경 없음", "option").onclick = async () => {
				try {
					const { patch } = await api({
						op: "patch",
						id: j.id
					});
					const a = document.createElement("a");
					a.href = URL.createObjectURL(new Blob([patch], { type: "text/plain" }));
					a.download = "SetTalk-" + j.id + ".patch";
					document.body.append(a);
					a.click();
					a.remove();
					setTimeout(() => URL.revokeObjectURL(a.href), 3e4);
				} catch (e) {
					report(e);
				}
			};
			if (j.status === "승인 대기") {
				if (j.recheckFailed) put(info, "strong", "재검사 실패 · 반영 보류");
				action("수정안 다시 검사 · AI 호출 없음", "recheck", "변경 충돌을 확인하고 임시 폴더에서 기존 검사와 선택한 테스트를 다시 실행할까요?");
			}
			if (j.branchInfo && j.status === "승인 대기") reviewTools(info, j, api, report, refresh);
			if (j.branchInfo) put(info, "pre", "로컬 검토 브랜치 · " + j.branchInfo.count + "개 파일\n" + j.branchInfo.branch + "\n" + j.branchInfo.commit);
			else if (j.status === "승인 대기") action(j.swarm ? "직원 변경 검토 후 통합 브랜치 생성" : "별도 Git 브랜치에 저장", "branch", (j.swarm ? "직원별 변경과 최종 통합안을 검토했나요? 직원 커밋 이력도 포함됩니다. " : "") + (manual ? "미검사 파일을 직접 확인했나요? " : "") + "현재 HEAD에서 로컬 검토 브랜치와 커밋을 만듭니다. 원본 폴더, 스테이징 영역, 원격 저장소는 유지합니다. 진행할까요?");
			if (j.status === "승인 대기") action(manual ? "직접 검증 후 반영" : "검토 완료 · 원본 반영", "apply", manual ? "자동 검사가 끝나지 않았습니다. 미검사 파일을 직접 검증했고 원본에 반영할까요?" : "변경 내용을 검토했나요? 선택한 원본 파일에 적용합니다.");
			if (j.status === "승인 대기" && j.members && j.rounds.length < j.maxRounds && j.calls + (j.review ? 2 : 1) <= j.limit) {
				const edit = put(diffPane, "details", "");
				put(edit, "summary", "반영 전 추가 수정 요청");
				const input = put(edit, "textarea", "");
				feedback = input;
				input.maxLength = 1200;
				input.placeholder = "예) 기존 함수 이름을 유지해서 다시 검토해 줘.";
				const handoff = modelPicker(edit, "이번 수정안 작성 모델", "", "optional");
				put(edit, "button", "총괄에게 보내기", "option").onclick = async function() {
					const target = handoff();
					if (!input.value.trim() || !await inlineCheck((target ? target.provider + " · " + target.model : "기존 팀") + "에 선택 파일 전체와 수정 의견을 보내 다시 검증할까요? 남은 보완 횟수와 호출 한도를 사용합니다.")) return;
					this.disabled = true;
					try {
						await api({
							op: "revise",
							lineComments: lineComments.filter((x) => x.note),
							handoff: target,
							id: j.id,
							expectedRevision: j.revision || 0,
							comment: input.value,
							consent: true
						});
						await refresh();
					} catch (e) {
						this.disabled = false;
						report(e);
					}
				};
			}
			if (j.status === "반영 완료") action("직전 변경 되돌리기", "undo", "새로 만든 파일은 제거하고 기존 파일을 복구합니다.");
			if (j.status === "복구 확인 필요") action("중단된 변경 복구", "recover", "변경 전 파일로 복원할까요?");
			if (j.status === "확인 대기" || tabs.firstChild.disabled && j.status !== "복구 확인 필요") action("작업 취소", "cancel", "진행 중인 AI 호출은 사용량이 발생할 수 있습니다. 결과를 폐기할까요?");
		}
		let refreshId = 0, running = false;
		async function refresh() {
			const seq = ++refreshId;
			clearTimeout(timer);
			const { job, staff: people, sessions = [] } = await api({ op: "status" }).catch((error) => {
				if (desk.isConnected && seq === refreshId) timer = setTimeout(() => refresh().catch(report), 4e3);
				throw error;
			});
			if (!desk.isConnected || seq !== refreshId) return;
			const bar = $("mission670");
			bar.replaceChildren();
			for (const item of sessions.filter((x) => [
				"실행 중",
				"실패",
				"중단됨",
				"확인 대기",
				"승인 대기"
			].includes(x.status))) put(bar, "button", item.status + " · " + item.goal.slice(0, 14)).onclick = () => openProjectDesk("", item.slot);
			if (!picker.matches(":focus") || !picker.options.length) {
				picker.replaceChildren();
				if (!sessions.some((s) => s.slot === "main")) picker.add(new Option("기본 작업", "main"));
				for (const item of sessions) picker.add(new Option(item.status + " · " + item.goal.slice(0, 48), item.slot));
				picker.add(new Option("＋ 다른 프로젝트 시작", "new"));
				picker.value = slot;
			}
			const oldLead = lead.value;
			staff = people;
			lead.replaceChildren();
			for (const a of staff) lead.add(new Option(a.name + (team.find((m) => m.id === a.id)?.role ? " · " + team.find((m) => m.id === a.id).role : "") + " — " + a.model, a.id));
			if (staff.some((a) => a.id === oldLead)) lead.value = oldLead;
			choose();
			paint(job);
			studio.render(job, sessions, slot);
			running = job?.status === "실행 중";
			clearTimeout(timer);
			if (running) timer = setTimeout(() => {
				if (desk.isConnected) refresh().catch(report);
			}, officeOnline ? 5e3 : 1800);
		}
		let changeTimer;
		window.addEventListener("office-change", () => {
			if (running && !changeTimer) changeTimer = setTimeout(() => {
				changeTimer = null;
				if (running && desk.isConnected) refresh().catch(report);
			}, 300);
		}, { signal: studio.signal });
		studio.signal.addEventListener("abort", () => {
			clearTimeout(timer);
			clearTimeout(changeTimer);
		});
		const recentKey = "project-roots-" + officeId + "-" + state.officeCode;
		let roots = [];
		try {
			roots = JSON.parse(localStorage.getItem(recentKey) || "[]").filter((x) => typeof x === "string").slice(0, 5);
		} catch {
			roots = [];
		}
		for (const name of roots) $("recentRoot").add(new Option(name, name));
		$("recentRoot").onchange = () => {
			$("rootPath").value = $("recentRoot").value;
		};
		$("chooseRoot").onclick = async () => {
			try {
				const v = await api({ op: "folder" });
				if (v.root) $("rootPath").value = v.root;
			} catch (e) {
				report(e);
			}
		};
		$("scanRoot").onclick = async () => {
			try {
				out.textContent = "";
				const v = await api({
					op: "scan",
					root: $("rootPath").value.trim(),
					goal: $("codeGoal").value.trim()
				});
				root = $("rootPath").value = v.root;
				$("suggestResult").textContent = "";
				const area = $("scope");
				area.replaceChildren();
				put(area, "p", (v.git ? "Git 작업 폴더 · " : "") + "최대 64개, 파일당 256KB 이하, 합계 768KB 미만 · 선택한 파일만 전송");
				$("codeGoal").dataset.paths = JSON.stringify(v.tracked || []);
				if (v.context?.length) {
					const banner = put(area, "label", "참고 지침 포함 · " + v.context.join(", "));
					const opt = put(banner, "input", "");
					opt.id = "useRules";
					opt.type = "checkbox";
				}
				const filter = put(area, "input", "");
				filter.placeholder = "파일명 검색";
				const list = put(area, "div", "", "files");
				try {
					localStorage.setItem(recentKey, JSON.stringify([root, ...roots.filter((x) => x !== root)].slice(0, 5)));
				} catch {}
				const changes = new Set(v.changed || []);
				const suggested = new Set(v.selected || []);
				if (suggested.size) $("suggestResult").textContent = "로컬에서 관련 파일 " + suggested.size + "개를 찾았습니다.";
				for (const f of new Set([
					...suggested,
					...changes,
					...v.files
				])) {
					const mark = suggested.has(f) ? "추천 · " : changes.has(f) ? "Git 변경 · " : "";
					box(list, mark + f, f).checked = suggested.has(f);
				}
				filter.oninput = () => {
					for (const l of list.children) l.hidden = !l.textContent.toLowerCase().includes(filter.value.toLowerCase());
				};
			} catch (e) {
				report(e);
			}
		};
		$("suggestCode").onclick = async function() {
			const goal = $("codeGoal").value.trim(), id = lead.value, folder = root;
			if (!folder || folder !== $("rootPath").value || !goal || !id) return report(Error("폴더, 요청, 총괄을 먼저 선택하세요."));
			const candidates = Array.from($("scope").querySelectorAll("input[type=checkbox]")).filter((b) => !b.parentElement.hidden).slice(0, 150);
			const names = candidates.map((b) => b.value);
			if (!names.length) return report(Error("검색 결과가 없습니다."));
			if (!await inlineCheck("총괄 AI에 요청문과 아래 " + names.length + "개 경로를 전송합니다. 파일 내용은 보내지 않습니다. 기존 선택이 추천 목록으로 바뀝니다.\n" + names.join("\n"))) return;
			this.disabled = true;
			try {
				out.textContent = "";
				$("suggestResult").textContent = "총괄이 파일명을 검토하고 있어요.";
				const v = await api({
					op: "recommend",
					goal,
					id,
					root: folder,
					names,
					consent: true
				});
				if (!desk.isConnected || root !== folder || lead.value !== id || goal !== $("codeGoal").value.trim() || !candidates[0].isConnected) return;
				for (const b of $("scope").querySelectorAll("input[type=checkbox]")) b.checked = v.names.includes(b.value);
				$("suggestResult").textContent = v.reason + " · " + v.names.join(", ") + " · 선택을 직접 바꿔도 돼요.";
			} catch (e) {
				if (desk.isConnected) {
					$("suggestResult").textContent = "추천 실패";
					report(e);
				}
			} finally {
				this.disabled = false;
			}
		};
		$("launchCode").onclick = async function() {
			if (!root || root !== $("rootPath").value.trim() || !checked("scope").length && !$("newName").value.trim()) {
				if (!$("rootPath").value.trim() || !$("codeGoal").value.trim()) return report(Error("요청과 폴더를 입력하세요."));
				await $("scanRoot").onclick();
				if (!root || root !== $("rootPath").value.trim() || out.textContent) return;
			}
			const names = checked("scope"), fresh = $("newName").value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
			names.push(...fresh);
			const ids = [lead.value, ...checked("crewPick")];
			if (!lead.value || !names.length || !$("codeGoal").value.trim()) return report(Error("수정 요청, 파일, 총괄을 확인하세요."));
			const editable = names.filter((n) => !/[.](test|spec)[.][cm]?js$|(^|\/)package[.]json$/i.test(n));
			const risk = editable.length >= 4 || editable.some((n) => /auth|permission|security|migration|schema|billing|payment|publish|credential|session|database|sqlite|(?:^|[/_.-])db(?:[/_.-]|$)|mailer|webhook|notification|smtp|dispatch|checkout|oauth|권한|결제|발송|[.]sql$/i.test(n));
			if ((risk || $("peerReview").checked || $("strictModel").checked) && ids.length === 1 && $("approvalPolicy").value !== "plan") return report(Error("독립 검토를 위해 직원 한 명을 더 선택하세요."));
			const limit = Number($("callLimit").value), review = (risk || $("peerReview").checked || $("strictModel").checked) && ids.length > 1 && $("approvalPolicy").value !== "plan", deep = $("extraRound").checked;
			const mcp = $("projectMcp").value ? JSON.parse($("projectMcp").value) : null;
			if (mcp && mcp.folder !== root) return report(Error("폴더가 바뀌었습니다. MCP 도구를 다시 선택하세요."));
			if (!await inlineCheck((mcp ? "MCP · " + mcp.name + " / " + mcp.tool + " · 실행마다 승인 필요\n" : "") + ($("extraRunner").value ? "추가 검사 · " + $("extraRunner").selectedOptions[0].text + " (Git 추적 소스와 설정을 임시 복사해 검사)\n" : "") + "선택 직원의 AI 서비스에 요청과 아래 파일의 내용이 전달됩니다. 긴 파일은 필요한 구간부터 조회합니다. 비밀 정보가 없는지 확인하세요. 보완 최대 " + (deep ? 2 : 1) + "회 · AI 호출 최대 " + limit + "회. 새 작업은 직전 되돌리기 기록을 대체합니다.\n" + staff.filter((a) => ids.includes(a.id)).map((a) => a.name + " / " + a.model).join(", ") + "\n" + names.join("\n"))) return;
			this.disabled = true;
			try {
				out.textContent = "";
				const started = await api({
					op: "start",
					native: $("native700").checked,
					single: $("singleOwner").checked,
					tokenLimit: Number($("tokenLimit").value),
					maxHealAttempts: +$("heal670").value,
					worktreeMode: $("tree670").checked,
					mountReadonlyDeps: $("deps670").checked,
					policy: $("approvalPolicy").value,
					context: !!$("useRules")?.checked,
					mcp,
					runner: $("extraRunner").value,
					mode: mode.value,
					swarm: $("swarmMode").checked,
					goal: $("codeGoal").value,
					root,
					names,
					fresh,
					ids,
					review,
					strict: $("strictModel").checked,
					limit,
					deep,
					consent: true,
					previous,
					test: $("doTest").checked,
					fallback: $("allowAlternate").checked
				});
				studio.submitted();
				slot = started?.slot || slot;
				await refresh();
			} catch (e) {
				report(e);
			} finally {
				this.disabled = false;
			}
		};
		refresh().catch(report);
	}
	function reviewLines(before, after) {
		const a = before === null ? [] : before.split("\n"), b = after.split("\n");
		let i = 0, j = 0, m = a.length, n = b.length, added = 0, removed = 0;
		while (i < m && i < n && a[i] === b[i]) i++;
		j = i;
		while (m > i && n > j && a[m - 1] === b[n - 1]) {
			m--;
			n--;
		}
		const first = Math.min(j + 1, b.length), width = n - j + 1, base = i, lines = [];
		const coarse = (m - i + 1) * width > 15e5;
		const matrix = coarse ? null : new Uint32Array((m - i + 1) * width);
		const pos = (x, y) => (x - base) * width + y - base;
		if (matrix) for (let x = m - 1; x >= i; x--) for (let y = n - 1; y >= j; y--) matrix[pos(x, y)] = a[x] === b[y] ? matrix[pos(x + 1, y + 1)] + 1 : Math.max(matrix[pos(x + 1, y)], matrix[pos(x, y + 1)]);
		while (i < m || j < n) {
			if (!coarse && i < m && j < n && a[i] === b[j]) {
				i++;
				j++;
				continue;
			}
			if (i < m && (coarse || j === n || matrix[pos(i + 1, j)] >= matrix[pos(i, j + 1)])) {
				removed++;
				lines.push({
					row: i + 1,
					sign: "-",
					text: "− " + (i + 1) + " │ " + a[i++]
				});
			} else {
				added++;
				lines.push({
					row: j + 1,
					sign: "+",
					text: "+ " + (j + 1) + " │ " + b[j++]
				});
			}
		}
		return {
			added,
			removed,
			lines,
			first,
			size: b.length,
			coarse
		};
	}
	function staticReview(parent, before, after, name) {
		const section = put(parent, "details");
		put(section, "summary", "화면 미리보기 · " + name);
		put(section, "small", "선택한 HTML과 CSS만 표시합니다. 스크립트와 네트워크는 차단됩니다.");
		const state = put(section, "select"), size = put(section, "select");
		state.setAttribute("aria-label", "미리보기 버전");
		size.setAttribute("aria-label", "미리보기 너비");
		state.add(new Option("수정안", "after"));
		if (before[name] != null) state.add(new Option("원본", "before"));
		for (const [label, width] of [
			["스마트폰", "390"],
			["태블릿", "834"],
			["PC", "1280"]
		]) size.add(new Option(label + " · " + width + "px", width));
		const viewport = put(section, "div");
		viewport.style.cssText = "overflow:auto;max-width:100%;padding:6px;background:#e7eef7;border-radius:12px";
		function render() {
			viewport.replaceChildren();
			if (!section.open) return;
			const files = state.value === "after" ? after : before;
			const frame = document.createElement("iframe");
			frame.setAttribute("sandbox", "");
			frame.referrerPolicy = "no-referrer";
			frame.title = "정적 화면 미리보기";
			frame.style.cssText = "display:block;background:white;border:0;height:460px;max-width:none;width:" + Number(size.value) + "px";
			frame.tabIndex = -1;
			const template = document.createElement("template");
			template.innerHTML = files[name];
			const body = template.content;
			for (const node of body.querySelectorAll("script,meta,base,object,iframe,frame,embed,svg,math,template,noscript")) node.remove();
			for (const link of body.querySelectorAll("link")) {
				const url = new URL("https://preview.invalid/" + name);
				let key;
				try {
					const target = new URL(link.getAttribute("href") || "", url);
					if (target.origin === url.origin) key = decodeURIComponent(target.pathname.slice(1));
				} catch {}
				if (link.rel === "stylesheet" && key?.endsWith(".css") && Object.hasOwn(files, key) && files[key]) {
					const css = document.createElement("style");
					css.textContent = files[key].replaceAll("<", "\\3c ");
					link.replaceWith(css);
				} else link.remove();
			}
			for (const tag of body.querySelectorAll("*")) for (const attr of [...tag.attributes]) if (/^(on|href|src|action|target|poster|data$|ping|formaction|autofocus)/i.test(attr.name)) tag.removeAttribute(attr.name);
			frame.srcdoc = "<!doctype html><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'\">" + template.innerHTML;
			viewport.append(frame);
		}
		section.ontoggle = state.onchange = size.onchange = render;
	}
	window.openProjectDesk = openProjectDesk;
	//#endregion
})();
