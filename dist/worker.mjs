import { chooseAIAction } from "./ai.mjs";
onmessage = ({ data: s }) => {
  let n = 0;
  try {
    let t = s.q[0],
      ms = t.k == "play" ? 3200 : t.k == "campaign" ? 650 : t.k == "march" ? 280 : 130;
    let a = chooseAIAction(s, ms, (_, k) => (n = k));
    postMessage({ index: a.index, n });
  } catch (e) {
    postMessage({ error: String(e), index: chooseAIAction(s).index });
  }
};
