import React, { useState } from 'react';
import { ClipboardText } from '@phosphor-icons/react';
import { api } from '../../api';
import { fmtDateTime } from '../../utils/formatters';

// Admin switch: does the สื่อสร้างสรรค์ form ask for work info (project name, link, video)?
export const WorkInfoCard = ({ workInfo, onChanged }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const open = !!workInfo?.open;

  const toggle = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api.put('/admin/work-info', { open: !open });
      onChanged(res.workInfo);
    } catch (err) {
      setError(err.message || 'บันทึกไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="adm-drive adm-workinfo" aria-labelledby="workinfo-title">
      <div className="adm-drive-head">
        <h2 id="workinfo-title"><ClipboardText size={24} weight="duotone" /> รับข้อมูลผลงาน (สื่อสร้างสรรค์)</h2>
        <button
          type="button"
          role="switch"
          aria-checked={open}
          aria-labelledby="workinfo-title"
          className="adm-switch"
          disabled={busy || !workInfo}
          onClick={toggle}
        >
          <span className="adm-switch-track" aria-hidden="true"><span /></span>
          {open ? 'เปิดอยู่' : 'ปิดอยู่'}
        </button>
      </div>
      <p className="adm-note">
        {open
          ? <>แบบฟอร์มแสดงส่วนข้อมูลผลงาน ลิงก์ และวิดีโอ ทีมที่ลงทะเบียนแล้วกรอกเพิ่มได้ถึง <strong>{fmtDateTime(workInfo.deadline)}</strong> โดยรายชื่อทีมยังถูกล็อก</>
          : 'แบบฟอร์มรับเฉพาะรายชื่อทีม เปิดเมื่อถึงช่วงส่งผลงาน ข้อมูลผลงานที่เคยกรอกไว้จะไม่หาย'}
      </p>
      {error && <p className="adm-note adm-note--error" role="alert">{error}</p>}
    </section>
  );
};
