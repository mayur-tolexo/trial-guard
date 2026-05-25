import type { TrialCandidate } from "../types";

export interface ToastCallbacks {
  onConfirm: (c: TrialCandidate) => void;
  onDismiss: () => void;
}

export function showTrialToast(
  c: TrialCandidate,
  cb: ToastCallbacks,
  root: Document = document,
): HTMLElement {
  const host = root.createElement("div");
  host.setAttribute("data-testid", "trial-guard-toast");
  host.style.cssText =
    "position:fixed;bottom:20px;right:20px;z-index:2147483647;background:#111;color:#fff;" +
    "padding:16px;border-radius:12px;font-family:system-ui,sans-serif;font-size:14px;" +
    "max-width:320px;box-shadow:0 8px 24px rgba(0,0,0,.35)";

  const len = c.trialLengthDays != null ? ` · ${c.trialLengthDays}-day trial` : "";
  const price = c.priceAfter != null ? ` · ${c.currency} ${c.priceAfter}/mo after` : "";

  const title = root.createElement("div");
  title.textContent = `Track this trial? ${c.merchant}${len}${price}`;
  title.style.marginBottom = "12px";

  const confirm = root.createElement("button");
  confirm.setAttribute("data-testid", "tg-confirm");
  confirm.textContent = "Track it";
  confirm.style.cssText = "background:#22c55e;color:#06210f;border:0;border-radius:8px;padding:6px 12px;cursor:pointer;font-weight:600";

  const dismiss = root.createElement("button");
  dismiss.setAttribute("data-testid", "tg-dismiss");
  dismiss.textContent = "Dismiss";
  dismiss.style.cssText = "background:transparent;color:#aaa;border:0;margin-left:8px;cursor:pointer";

  confirm.onclick = () => {
    cb.onConfirm(c);
    host.remove();
  };
  dismiss.onclick = () => {
    cb.onDismiss();
    host.remove();
  };

  host.append(title, confirm, dismiss);
  root.body.appendChild(host);
  return host;
}
