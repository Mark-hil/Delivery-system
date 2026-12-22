import React from "react";
import { PolicyAcceptance } from "@/types";
import { formatDate } from "@/utils/formatters";

interface Props {
  name: string;
  acceptances: PolicyAcceptance[] | undefined;
  onClose: () => void;
}

export const PolicyAuditModal: React.FC<Props> = ({ name, acceptances, onClose }) => {
  if (!name) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(event) => event.stopPropagation()} style={{ maxWidth: 620 }}>
        <div className="modal-header">
          <div>
            <h3>Agreement audit</h3>
            <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>{name}</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {!acceptances?.length ? (
          <p className="muted" style={{ fontSize: 12.5 }}>No recorded policy acceptance was found.</p>
        ) : (
          acceptances.map((item) => (
            <div key={`${item.documentId}-${item.version}`} style={{ borderBottom: "1px solid var(--line)", padding: "10px 0" }}>
              <div style={{ fontWeight: 700, fontSize: 12.5 }}>{item.title}</div>
              <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                Version {item.version} · Accepted {formatDate(item.acceptedAt)}
              </div>
              <div className="muted" style={{ fontSize: 10.5, marginTop: 3, wordBreak: "break-word" }}>
                {item.acceptedAt} · {item.userAgent}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
