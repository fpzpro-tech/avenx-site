"use client";

import { useEffect, useRef, useState } from "react";
import { COACH_QUICK_ACTIONS, buildCoachChatResponse, type AICoachChatContext, type CoachQuickActionId } from "@/lib/coach/chat";

type Msg = { id: number; role: "user" | "coach"; text: string };

export function CoachChat({ context }: { context: AICoachChatContext }) {
  const [messages, setMessages] = useState<Msg[]>(() => [
    {
      id: 0,
      role: "coach",
      text: context.coachNoteSnippet
        ? `${context.coachNoteSnippet} Pose-moi une question sur ta séance, ta fatigue ou ta progression.`
        : "Je suis là pour ta séance, ta récupération et ta progression. Choisis une question rapide ou écris-moi.",
    },
  ]);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, typing]);

  function ask(userText: string, quickActionId?: CoachQuickActionId) {
    const label = quickActionId ? COACH_QUICK_ACTIONS.find((q) => q.id === quickActionId)!.label : userText.trim();
    if (!label) return;
    const reply = buildCoachChatResponse({ context, userText: userText.trim(), quickActionId });
    setMessages((m) => [...m, { id: m.length, role: "user", text: label }]);
    setText("");
    setTyping(true);
    window.setTimeout(() => {
      setTyping(false);
      setMessages((m) => [...m, { id: m.length, role: "coach", text: reply.coachText }]);
    }, 450);
  }

  return (
    <section className="chat rise">
      <div className="g-panel chat-log" aria-live="polite">
        {messages.map((m) => (
          <p key={m.id} className={`chat-msg ${m.role}`}>
            {m.text}
          </p>
        ))}
        {typing && (
          <p className="chat-msg coach typing" aria-label="Le coach écrit">
            <span />
            <span />
            <span />
          </p>
        )}
        <div ref={end} />
      </div>
      <div className="chat-quick" role="toolbar" aria-label="Questions rapides">
        {COACH_QUICK_ACTIONS.map((q) => (
          <button key={q.id} onClick={() => ask("", q.id)} disabled={typing}>
            {q.label}
          </button>
        ))}
      </div>
      <form
        className="g-panel fr-search"
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Écris au coach…" aria-label="Message au coach" maxLength={300} enterKeyHint="send" />
        <button className="g-btn gold" disabled={!text.trim() || typing}>
          Envoyer
        </button>
      </form>
      <p className="g-muted fr-help">Le coach ne remplace pas un avis médical. En cas de douleur forte ou de malaise, consulte un professionnel de santé.</p>
    </section>
  );
}
