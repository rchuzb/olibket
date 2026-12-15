# src/lib rules
- Special waste orders change only through submit_special_order/special_order_action; vehicleFit in src/lib/services.ts mirrors the assign checks. Why: quote, acceptance and compatibility are enforced server-side.
- Tariffs are rows in public.tariffs (seeded per organisation by trigger); read the tariff in force with tariffOn, never hard-code amounts in UI text. Why: regions and dates change.
- vehicle_mahallas is the source of truth; set_vehicle_mahallas keeps vehicles.assigned_mahallas in sync. Why: one vehicle serves several mahallas.
- Repeat-visit classification lives in record_repeat_visit and repeatReasons (same lists). Why: necessary trips must never count as waste.
- Assistant: the model only selects tools from src/lib/assistant.ts; runTool computes text from caller-scoped rows and returns links, never mutations. Why: no invented figures or unapproved changes.
- Contract text comes from contractDocument (src/lib/contract.ts); non-active contracts are always labelled drafts. PDF rendering stays in the browser (contract-pdf.ts, Noto Sans assets). Why: tested wording, Unicode-safe output.
- Uploaded files go to the private olibket-files bucket under <organization>/<area>/…; show them with signed URLs. Why: storage policies key on the folder.
- Format money with fmtInt/fmtSum. Why: some browsers lack Uzbek number grouping.
