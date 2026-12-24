import React from 'react';
import { Prohibit } from '@phosphor-icons/react';
import { fmtDateTime } from '../../utils/formatters';

// Takes the place of the whole form once the university has said it will not enter
export const DeclinedNotice = ({ name, declinedAt }) => (
  <div className="card" style={{ alignItems: 'center', textAlign: 'center', gap: '14px', padding: '44px 24px' }}>
    <Prohibit size={44} weight="duotone" color="#5B5F70" aria-hidden="true" />
    <div>
      <h3 style={{ fontSize: 'var(--fs-xl)', fontWeight: 700 }}>แจ้งไม่เข้าร่วมการแข่งขันแล้ว</h3>
      <p style={{ fontWeight: 600, marginTop: '4px' }}>{name}</p>
      <p style={{ color: 'var(--text-muted)', marginTop: '4px' }}>แจ้งเมื่อ {fmtDateTime(declinedAt)}</p>
    </div>
    <p style={{ color: 'var(--text-muted)' }}>หากต้องการเปลี่ยนแปลง กรุณาติดต่อกองอำนวยการ</p>
  </div>
);
