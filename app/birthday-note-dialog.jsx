'use client';

import { Button, Modal } from 'antd';
import { useEffect, useState } from 'react';
import { birthdayNoteOpening, birthdayNotePath, birthdayNoteTitle } from '../src/launch-copy.mjs';

const sessionKey = 'builder-birthday-note-2026';

function rememberVisit() {
  try {
    window.sessionStorage.setItem(sessionKey, 'shown');
  } catch {
    // The note still opens from its link when browser storage is unavailable.
  }
}

export default function BirthdayNoteDialog({ children }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (document.visibilityState !== 'visible' || document.activeElement !== document.body) return;
      try {
        if (window.sessionStorage.getItem(sessionKey)) return;
        window.sessionStorage.setItem(sessionKey, 'shown');
      } catch {
        return;
      }
      setOpen(true);
    }, 1600);

    return () => window.clearTimeout(timer);
  }, []);

  function openNote(event) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    rememberVisit();
    setOpen(true);
  }

  return (
    <>
      <Button className="button primary builder-control birthday-trigger" type="primary"
        href={birthdayNotePath} aria-haspopup="dialog" onClick={openNote}>
        {children}
      </Button>
      <Modal
        title={<h2>{birthdayNoteTitle}</h2>}
        open={open}
        centered
        width={760}
        footer={null}
        onCancel={() => setOpen(false)}
        rootClassName="birthday-dialog"
        mask={{ closable: true }}
        styles={{
          container: { padding: 'var(--birthday-dialog-padding)', background: 'var(--page)', borderRadius: 0 },
          header: { marginBottom: '1rem', background: 'transparent' },
          close: { color: 'var(--night)', background: 'var(--page)', borderRadius: 0 },
        }}
      >
        <img className="birthday-dialog-portrait" src="/assets/portrait-heritage.webp"
          alt="Olayinka Oluwadara in traditional attire" width="900" height="1353" />
        <p>{birthdayNoteOpening}</p>
        <Button className="button primary builder-control" type="primary" href={birthdayNotePath}>
          Read the full note
        </Button>
      </Modal>
    </>
  );
}
