/** 바깥에서 온 글자로 찾는 표 — 'constructor'·'__proto__' 같은 글자로 객체 기본 속성이 잡히지 않게 원형을 뗀다 */
export function byId<T extends object>(o: T): T {
  return Object.assign(Object.create(null), o);
}
