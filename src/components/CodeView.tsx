import { memo, useMemo } from "react";
import type { LangId } from "../types";
import { highlight } from "../highlight";
import type { TypingSession } from "../engine/session";

interface Props {
  session: TypingSession;
  lang: LangId | null;
  focus: string | null;
  /** cambia en cada pulsación para forzar el render */
  version: number;
  shake: boolean;
}

function CodeViewInner({ session, lang, focus, shake }: Props) {
  const text = session.text;
  const toks = useMemo(() => highlight(text, lang), [text, lang]);
  const lines = useMemo(() => {
    const out: { start: number; end: number }[] = [];
    let start = 0;
    for (let i = 0; i <= text.length; i++) {
      if (i === text.length || text[i] === "\n") {
        out.push({ start, end: i });
        start = i + 1;
      }
    }
    return out;
  }, [text]);

  // sangrías que hay que escribir (proyectos): se muestran con · y →
  const indent = useMemo(() => {
    const out = new Array<boolean>(text.length).fill(false);
    if (!session.manualIndent) return out;
    let lineStart = true;
    for (let i = 0; i < text.length; i++) {
      if (text[i] === "\n") lineStart = true;
      else if (lineStart && (text[i] === " " || text[i] === "\t")) out[i] = true;
      else lineStart = false;
    }
    return out;
  }, [text, session.manualIndent]);

  const pos = session.pos;
  const curLine = lines.findIndex((l) => pos >= l.start && pos <= l.end);

  return (
    <div className="code-lines">
      {lines.map((l, li) => {
        // Si la línea termina con un comentario salteado pero pide Enter, dibujamos `↵` justo antes del comentario.
        let nlSlot = l.end;
        if (l.end < text.length && !session.auto[l.end] && l.end > l.start && session.auto[l.end - 1]) {
          let k = l.end;
          while (k > l.start && session.auto[k - 1]) k--;
          if (k > l.start) nlSlot = k;
        }
        const inlineNl = nlSlot < l.end;
        const nlSpan = (idx: number, key: string | number, emptyChar: string) => {
          const cls = ["ch", session.auto[idx] ? "auto" : idx < pos ? "typed" : "pending", "nl"];
          if (idx === pos) cls.push("cursor");
          if (idx === pos && shake) cls.push("shake", "err");
          return (
            <span key={key} className={cls.join(" ")}>
              {idx === pos ? "↵" : emptyChar}
            </span>
          );
        };
        const chars = [];
        for (let i = l.start; i <= l.end && i < text.length + 1; i++) {
          const isNl = i === l.end;
          if (isNl && i >= text.length) break;
          if (isNl) {
            if (!inlineNl) chars.push(nlSpan(i, i, " "));
            continue;
          }
          if (inlineNl && i === nlSlot) chars.push(nlSpan(l.end, `${l.end}-nl`, ""));
          const ch = text[i];
          const cls = ["ch"];
          if (session.auto[i]) cls.push("auto");
          else if (i < pos) cls.push(session.wrong.has(i) ? "wrong" : "typed");
          else cls.push("pending");
          if (i === pos) cls.push("cursor");
          if (i === pos && shake) cls.push("shake", "err");
          if (i < pos && session.errors.has(i) && !session.wrong.has(i)) cls.push("errmark");
          if (indent[i]) cls.push("ind");
          if (text[i] === "\t") cls.push("tab");
          cls.push("tk-" + toks[i]);
          if (focus && text[i] === focus && i >= pos) cls.push("focus-sym");
          const shown = session.wrong.has(i) && i < pos ? session.wrong.get(i)! : ch;
          chars.push(
            <span key={i} className={cls.join(" ")}>
              {indent[i] ? (text[i] === "\t" ? "→" : i < pos ? " " : "·") : shown === " " ? " " : shown}
            </span>,
          );
        }
        return (
          <div key={li} className={"code-line" + (li === curLine ? " current" : "")}>
            <span className="ln">{li + 1}</span>
            <span>{chars}</span>
          </div>
        );
      })}
    </div>
  );
}

export const CodeView = memo(CodeViewInner);
