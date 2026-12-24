import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { prefersReducedMotion } from '../../hooks/useSwapTransition';
import { usePortal } from '../../context/PortalContext';
import { SectionNum } from './SectionNum';
import { MemberModal } from './MemberModal';
import { initials } from '../../utils/formatters';
import { getTrack, trackRoles, defaultRole, hasMultipleRoles, competitionLabel, personLabel as trackPersonLabel } from '../../data/tracks';
import { Plus, PencilSimple, Trash, WarningCircle, Prohibit } from '@phosphor-icons/react';

const fullTitleName = (m) => [m.title, m.fullName].filter(Boolean).join(' ');

export const TeamMembersSection = ({ trackId, isLocked, error, number, done, onDecline }) => {
  const { submissions, removeMember } = usePortal();
  const sub = submissions[trackId] || { members: [] };

  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [modalType, setModalType] = useState('student');
  const [editingMember, setEditingMember] = useState(null);
  const [removing, setRemoving] = useState(null); // member awaiting delete confirmation

  useEffect(() => {
    if (!removing) return;
    const onKey = (e) => { if (e.key === 'Escape') setRemoving(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [removing]);

  // A member added just now flies from the centre of the screen (where the modal was) into its row
  const listRef = useRef(null);
  const knownIds = useRef(null);
  const memberIds = sub.members.map(m => m.id).join('|');
  useLayoutEffect(() => {
    const ids = sub.members.map(m => m.id);
    const known = knownIds.current;
    knownIds.current = new Set(ids);
    if (!known || prefersReducedMotion() || !listRef.current) return;
    ids.filter(id => !known.has(id)).forEach(id => {
      const row = listRef.current.querySelector(`[data-member-id="${CSS.escape(String(id))}"]`);
      if (!row || typeof row.animate !== 'function') return;
      const r = row.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) row.scrollIntoView({ block: 'nearest' });
      const box = row.getBoundingClientRect();
      const dx = window.innerWidth / 2 - (box.left + box.width / 2);
      const dy = window.innerHeight / 2 - (box.top + box.height / 2);
      row.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(0.6)`, opacity: 0, boxShadow: '0 0 0 0 rgba(255, 95, 28, 0)' },
        { transform: 'translate(0, 0) scale(1.03)', opacity: 1, boxShadow: '0 0 0 4px rgba(255, 95, 28, 0.35)', offset: 0.7 },
        { transform: 'none', opacity: 1, boxShadow: '0 0 0 0 rgba(255, 95, 28, 0)' }
      ], { duration: 650, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    });
  }, [memberIds]); // eslint-disable-line react-hooks/exhaustive-deps

  const track = getTrack(trackId);
  const advisorLimit = track.advisorCount ?? 1;
  const minCompetitors = track.minCompetitors ?? 1;
  const maxCompetitors = track.maxCompetitors;
  const isParticipants = !!track.participantsOnly;
  const showRoleBadge = !isParticipants;
  const roles = trackRoles(track);
  const personLabel = trackPersonLabel(track);
  const advisors = sub.members.filter(m => m.type === 'advisor');
  const students = sub.members.filter(m => m.type === 'student');
  const canAddAdvisor = advisorLimit > 0 && advisors.length < advisorLimit;
  const canAddStudent = !maxCompetitors || students.length < maxCompetitors;

  const openAdd = (type) => {
    setModalType(type);
    setEditingMember(null);
    setMemberModalOpen(true);
  };

  const openEdit = (member) => {
    setModalType(member.type);
    setEditingMember(member);
    setMemberModalOpen(true);
  };

  const missing = (key, text) => <span key={key} style={{ color: 'var(--danger)', fontWeight: 600 }}>{text}</span>;

  // Second line under a name: department · student ID · year (missing info shown in red)
  const metaLine = (m) => [
    !isParticipants && (m.dept || missing('nodept', 'ยังไม่ระบุหน่วยงาน')),
    track.picksCompetition && (competitionLabel(m.competition) || missing('nocomp', 'ยังไม่เลือกประเภทการแข่งขัน')),
    !track.noPhoto && !m.photo?.dataUrl && missing('nophoto', 'ยังไม่มีรูปถ่าย'),
    !isParticipants && m.studentId,
    !isParticipants && m.year ? `ปี ${m.year}` : ''
  ].filter(Boolean).reduce((acc, part, i) => (i === 0 ? [part] : [...acc, ' · ', part]), []);

  // Person's photo, or initials until a photo is uploaded
  const avatar = (m, colors) => (
    <div className="avatar" style={{ ...colors, overflow: 'hidden', width: '48px', height: '48px' }}>
      {m.photo?.dataUrl
        ? <img src={m.photo.dataUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        : initials(m.fullName)}
    </div>
  );

  const rowActions = (m, extra = null) => !isLocked && (
    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
      {extra}
      <button type="button" className="btn btn-sm" onClick={() => openEdit(m)}>
        <PencilSimple size={15} weight="bold" />
        <span>แก้ไข</span>
      </button>
      <button type="button" className="btn btn-sm btn-danger" onClick={() => setRemoving(m)}>
        <Trash size={15} weight="bold" />
        <span>ลบ</span>
      </button>
    </div>
  );

  return (
    <div className="card" id="section-team" ref={listRef}>
      {/* Header */}
      <div className="section-head">
        <div>
          <h3 className="section-title">
            <SectionNum number={number} done={done} />
            {isParticipants ? `รายชื่อ${personLabel}` : 'รายชื่อทีม'} <span className="required">*</span>
          </h3>
          <p className="section-desc">
            {isParticipants ? (
              track.picksCompetition
                ? `เพิ่ม${personLabel}ได้ประเภทการแข่งขันละ 1 คน`
                : `${personLabel} ${maxCompetitors > 1 ? `1-${maxCompetitors}` : '1'} คน ทุกคนต้องมีรูปถ่าย`
            ) : (
              <>
                อาจารย์ผู้ควบคุมทีม {advisorLimit > 1 ? `1-${advisorLimit}` : '1'} ท่าน
                {' และ '}ผู้แข่งขัน {minCompetitors === maxCompetitors ? maxCompetitors : `${minCompetitors}-${maxCompetitors}`} คน
                {hasMultipleRoles(track) && ` (${roles.map(r => `${r.name} ${r.max}`).join(' · ')})`}
                {track.backstageCap ? ` · รวมฝ่าย Backstage ไม่เกิน ${track.backstageCap} คน` : ''}
                {' '}ทุกคนต้องมีรูปถ่ายและหน่วยงาน
              </>
            )}
          </p>
        </div>

        {!isLocked && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {canAddAdvisor && (
              <button type="button" className="btn btn-yellow" onClick={() => openAdd('advisor')}>
                <Plus size={16} weight="bold" />
                <span>เพิ่มอาจารย์</span>
              </button>
            )}
            {canAddStudent && (
              <button type="button" className="btn btn-blue" onClick={() => openAdd('student')}>
                <Plus size={16} weight="bold" />
                <span>เพิ่ม{personLabel}</span>
              </button>
            )}
            {onDecline && (
              <button type="button" className="btn" onClick={onDecline}>
                <Prohibit size={16} weight="bold" />
                <span>ไม่ประสงค์เข้าร่วมการแข่งขัน</span>
              </button>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="alert alert-error">
          <WarningCircle size={18} weight="fill" />
          <span>{error}</span>
        </div>
      )}

      {/* Advisors */}
      {advisorLimit > 0 && (
        <div>
          <div className="subhead">
            อาจารย์ผู้ควบคุมทีม{' '}
            <span className="badge badge-yellow">{advisors.length}/{advisorLimit}</span>
          </div>

          {advisors.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {advisors.map((a, i) => (
                <div key={a.id} data-member-id={a.id} className="row-item row-enter" style={{ '--i': i, background: '#FFFDF5', borderColor: '#F5E8BE' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0 }}>
                    {avatar(a, { background: 'var(--yellow-bg)', color: '#B07A00' })}
                    <div style={{ minWidth: 0 }}>
                      <div className="row-title">{fullTitleName(a)}</div>
                      <div className="row-meta">{metaLine(a)}</div>
                    </div>
                  </div>
                  {rowActions(a)}
                </div>
              ))}
            </div>
          ) : (
            <div
              className={`dropzone ${isLocked ? '' : 'clickable'}`}
              onClick={() => !isLocked && openAdd('advisor')}
            >
              <div>ยังไม่มีอาจารย์ผู้ควบคุมทีม</div>
              {!isLocked && <div className="dropzone-action">+ เพิ่มอาจารย์ผู้ควบคุมทีม</div>}
            </div>
          )}
        </div>
      )}

      {/* Competitors / Participants */}
      <div>
        <div className="subhead">
          {personLabel}{' '}
          <span className="badge badge-blue">{students.length}{maxCompetitors ? `/${maxCompetitors}` : ''}</span>
        </div>

        {students.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {students.map((st, index) => (
              <div key={st.id} data-member-id={st.id} className="row-item row-enter" style={{ '--i': index }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0 }}>
                  {avatar(st, {
                    background: 'var(--blue-bg)',
                    color: 'var(--blue-text)'
                  })}
                  <div style={{ minWidth: 0 }}>
                    <div className="row-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span>{index + 1}. {fullTitleName(st)}</span>
                      {showRoleBadge && (
                        <span className="badge badge-blue">{st.role || defaultRole(track)}</span>
                      )}
                    </div>
                    <div className="row-meta">{metaLine(st)}</div>
                  </div>
                </div>
                {rowActions(st)}
              </div>
            ))}
          </div>
        ) : (
          <div
            className={`dropzone ${isLocked ? '' : 'clickable'}`}
            onClick={() => !isLocked && openAdd('student')}
          >
            <div>ยังไม่มี{personLabel} (ต้องมีอย่างน้อย 1 คน)</div>
            {!isLocked && <div className="dropzone-action">+ เพิ่ม{personLabel}</div>}
          </div>
        )}
      </div>

      {removing && (
        <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setRemoving(null); }}>
          <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="remove-member-title" style={{ width: 'min(100%, 440px)' }}>
            <div className="modal-header"><div id="remove-member-title" className="modal-title">ลบรายชื่อ</div></div>
            <div className="modal-body">
              <p>ต้องการลบ <strong>{fullTitleName(removing)}</strong> ออกจากทีมใช่หรือไม่</p>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setRemoving(null)} autoFocus>ยกเลิก</button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => { removeMember(trackId, removing.id); setRemoving(null); }}
              >
                <Trash size={16} weight="bold" />
                <span>ลบ</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <MemberModal
        isOpen={memberModalOpen}
        onClose={() => setMemberModalOpen(false)}
        trackId={trackId}
        initialType={modalType}
        initialMember={editingMember}
      />
    </div>
  );
};
