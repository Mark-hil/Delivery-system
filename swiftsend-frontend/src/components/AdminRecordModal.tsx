import React from "react";

import { Icon } from "./Icon";

export interface AdminRecordDetail {
  label: string;
  value: React.ReactNode;
}

interface Props {
  visible: boolean;
  title: string;
  details: AdminRecordDetail[] | null;
  loading?: boolean;
  onClose: () => void;
}

export const AdminRecordModal: React.FC<Props> = ({ visible, title, details, loading = false, onClose }) => {
  if (!visible) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(event) => event.stopPropagation()} style={{ maxWidth: 620 }}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close">
            <Icon name="close" size={16} />
          </button>
        </div>
        <div style={{ maxHeight: "65vh", overflowY: "auto" }}>
          {loading || !details ? (
            <div className="loading-center"><div className="spinner" /></div>
          ) : details.map((detail) => (
            <div key={detail.label} className="kv-row" style={{ alignItems: "flex-start", gap: 16 }}>
              <span className="k">{detail.label}</span>
              <span className="v" style={{ textAlign: "right", overflowWrap: "anywhere" }}>{detail.value}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
