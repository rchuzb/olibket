import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { contractDocument, type ContractInput } from "@/lib/contract";

/** Two steps so the download itself starts straight from a tap (phones drop it after a long wait). */
/** Remounts when the contract changes, so a prepared file can never outlive the data it was built from. */
export function ContractPdfButton({ input }: { input: ContractInput }) {
  return <PdfButton key={JSON.stringify(input)} input={input} />;
}

function PdfButton({ input }: { input: ContractInput }) {
  const doc = contractDocument(input);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const build = useMutation({
    mutationFn: async () => {
      const { contractPdf } = await import("@/lib/contract-pdf");
      return URL.createObjectURL(await contractPdf(doc));
    },
    onSuccess: setUrl,
    onError: () => toast.error("PDF faylni tayyorlab bo‘lmadi. Qayta urinib ko‘ring."),
  });
  const label = doc.draft ? "Shartnoma loyihasi (PDF)" : "Shartnoma nusxasi (PDF)";
  if (url) return <Button asChild variant="outline" size="sm"><a href={url} download={doc.fileName}><Download /> {label}ni yuklab olish</a></Button>;
  return <Button variant="outline" size="sm" disabled={build.isPending} onClick={() => build.mutate()}>{build.isPending ? <Loader2 className="animate-spin" /> : <FileText />} {label}ni tayyorlash</Button>;
}
