import React from "react";
import { PolicyDocument } from "@/services/policy";

interface Props {
  document: PolicyDocument | null;
  onClose: () => void;
}

export const PolicyModal: React.FC<Props> = ({ document, onClose }) => {
  if (!document) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(event) => event.stopPropagation()} style={{ maxWidth: 620 }}>
        <div className="modal-header">
          <div>
            <h3>{document.title}</h3>
            <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
              Version {document.version} · Effective {document.effectiveDate}
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div style={{ maxHeight: "55vh", overflowY: "auto", paddingRight: 4 }}>
          {document.sections.map((section) => (
            <section key={section.heading} style={{ marginBottom: 16 }}>
              <h4 style={{ fontSize: 13, marginBottom: 5 }}>{section.heading}</h4>
              <p className="muted" style={{ fontSize: 12.5, lineHeight: 1.65, margin: 0 }}>{section.text}</p>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};
