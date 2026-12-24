import React, { useEffect, useState } from 'react';
import { WarningCircle } from '@phosphor-icons/react';

// "ไม่ประสงค์เข้าร่วมการแข่งขัน": asks once before the notice is recorded.
// onConfirm: async () => { success, error? }
export const DeclineModal = ({ isOpen, onClose, onConfirm, track, groupName }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setBusy(false);
      setError('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || busy) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, busy, onClose]);

  if (!isOpen) return null;

  const confirm = async () => {
    setBusy(true);
    setError('');
    const res = await onConfirm();
    if (!res?.success) {
      setBusy(false);
      setError(res?.error || 'บันทึกไม่สำเร็จ กรุณาลองใหม่');
    }
  };

  return (
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="decline-title" style={{ width: 'min(100%, 460px)' }}>
        <div className="modal-header"><div id="decline-title" className="modal-title">ไม่ประสงค์เข้าร่วมการแข่งขัน</div></div>
        <div className="modal-body">
          {error && (
            <div className="alert alert-error" role="alert">
              <WarningCircle size={20} weight="fill" />
              <span>{error}</span>
            </div>
          )}
          <p>
            ยืนยันว่ามหาวิทยาลัยของท่านจะไม่ส่งทีมเข้าแข่งขัน{' '}
            <strong>{track?.full}{groupName ? ` · ${groupName}` : ''}</strong> ใช่หรือไม่
          </p>
          <div className="alert alert-error" style={{ fontWeight: 500 }}>
            <WarningCircle size={20} weight="fill" />
            <span>เมื่อยืนยันแล้ว <strong>จะยกเลิกเองไม่ได้</strong> หากต้องการเปลี่ยนแปลงต้องติดต่อกองอำนวยการ</span>
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose} disabled={busy} autoFocus>กลับ</button>
          <button type="button" className="btn btn-danger" onClick={confirm} disabled={busy}>
            {busy ? 'กำลังบันทึก…' : 'ยืนยันไม่เข้าร่วม'}
          </button>
        </div>
      </div>
    </div>
  );
};
