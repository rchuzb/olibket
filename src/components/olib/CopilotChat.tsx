import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { Bot, Loader2, Send } from "lucide-react";
import { askCopilot } from "@/lib/copilot.functions";
import { errorMessage } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
export function CopilotChat() {
  const ask = useServerFn(askCopilot);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<{ question: string; answer: string; source: string }[]>(
    [],
  );
  const mutation = useMutation({
    mutationFn: (q: string) => ask({ data: { question: q } }),
    onSuccess: (r, q) => {
      setMessages((a) => [...a, { question: q, ...r }]);
      setQuestion("");
    },
  });
  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <div className="border-b pb-4">
        <Bot className="mb-2 size-8 text-primary" />
        <h2 className="font-display text-xl font-bold">AI yordamchi</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Reyslar, muddatlar, nosozliklar va tejam. Amallar dispetcher tasdig‘isiz bajarilmaydi.
        </p>
      </div>
      {messages.map((m, i) => (
        <article key={i} className="space-y-3 border-b pb-4">
          <p className="font-semibold">{m.question}</p>
          <p className="text-xs font-medium text-primary">
            {m.source === "ai"
              ? "AI yordamchi · tekshirilgan qoidaviy hisob"
              : "Qoidaviy yordamchi · AI javobi mavjud emas"}
          </p>
          <p className="whitespace-pre-line text-sm leading-relaxed">{m.answer}</p>
        </article>
      ))}
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate(question);
        }}
      >
        <Textarea
          aria-label="AI yordamchiga savol"
          placeholder="Bugun qaysi ko‘chalarni birlashtirish mumkin?"
          maxLength={1000}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={mutation.isPending}
        />
        {mutation.isError && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(mutation.error)} Savolingiz saqlanib turibdi.
          </p>
        )}
        <Button type="submit" disabled={question.trim().length < 3 || mutation.isPending}>
          {mutation.isPending ? <Loader2 className="animate-spin" /> : <Send />}
          {mutation.isPending ? "Ma’lumotlar tahlil qilinmoqda…" : "Yuborish"}
        </Button>
      </form>
    </section>
  );
}
