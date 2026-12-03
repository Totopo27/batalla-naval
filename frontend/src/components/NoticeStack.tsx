import type { Notice } from "../lib/errors";
import { IconAlert, IconArrowUpRight, IconClose, IconInfo } from "./icons";

export type StackedNotice = { id: string; notice: Notice };

type NoticeStackProps = {
  notices: StackedNotice[];
  onDismiss: (id: string) => void;
};

export function NoticeStack({ notices, onDismiss }: NoticeStackProps) {
  if (notices.length === 0) return null;

  return (
    <div className="notice-stack" aria-live="polite">
      {notices.map(({ id, notice }) => {
        const Icon = notice.tone === "info" ? IconInfo : IconAlert;
        return (
          <div key={id} className="notice" data-tone={notice.tone} role="status">
            <Icon size={17} />
            <div className="notice-body">
              <strong>{notice.title}</strong>
              <p>{notice.detail}</p>
              {notice.action ? (
                <a
                  className="btn btn-ghost btn-sm"
                  href={notice.action.href}
                  target="_blank"
                  rel="noreferrer"
                >
                  {notice.action.label}
                  <IconArrowUpRight size={14} />
                </a>
              ) : null}
            </div>
            <button type="button" onClick={() => onDismiss(id)} aria-label="Descartar aviso">
              <IconClose size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
