// Source-free admission oracle; not a runtime or guest compiler.
export function admit(s, request, fault = null) {
  if (!request.explicit || request.ambiguous || request.kind !== "SupervisorRef")
    return "COMPILE_REJECT";
  if (!s.open || !request.authenticated || request.domain !== s.domain ||
      request.id !== s.id || request.generation !== s.generation ||
      s.children.has(request.child) || s.children.size >= s.quota ||
      s.credits <= 0) return "REJECT";
  // Abstract atomic transition: no external observer sees partial state.
  if (fault === "cancel" || fault === "allocation") return "ROLLBACK";
  s.children.add(request.child);
  s.credits--;
  return "ADMIT";
}
export function shutdown(s) {
  s.open = false;
  const retired = [...s.children];
  s.credits += retired.length;
  s.children.clear();
  return retired;
}
