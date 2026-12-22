// Block recognizable credentials without logging the input or the matched value.
const credential=/(?:\b(?:sk-[a-z0-9_-]{20,}|gh[pousr]_[a-z0-9]{30,}|github_pat_[a-z0-9_]{30,}|AIza[\w-]{35}|sb_secret_[\w-]{18,}|AKIA[A-Z0-9]{16}|eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,})|-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----|\bbearer[ \t]+[\w.+/=-]{16,}|(?:api[_-]?key|access[_-]?token|refresh[_-]?token|password|비밀번호)["']?\s*[:=]\s*["']?[^\s"'<>]{8,})/i
export function guard(text){
 if(typeof text==='string'&&credential.test(text.normalize('NFKC')))throw Error('인증 정보로 보이는 내용이 있어요. 키나 비밀번호를 지우고 다시 시도하세요.')
 return text
}
