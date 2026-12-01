import React, { useEffect, useState } from 'react';
import changelogData from '../../data/changelog.json';

interface VersionInfo {
  version: string;
  date: string;
  features?: string[];
  fixes?: string[];
}

export const ChangelogModal: React.FC = () => {
  const [hasNewUpdate, setHasNewUpdate] = useState(false);
  const currentVersion = import.meta.env.VITE_APP_VERSION || '1.0.0';
  const versions: VersionInfo[] = changelogData.versions;

  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    const lastSeen = localStorage.getItem('lastSeenVersion');
    if (lastSeen !== currentVersion) {
      setHasNewUpdate(true);
    }
  }, [currentVersion]);

  const handleOpen = () => {
    setHasNewUpdate(false);
    localStorage.setItem('lastSeenVersion', currentVersion);
    setShowModal(true);
  };

  return (
    <>
      <span 
        onClick={handleOpen}
        style={{ cursor: 'pointer', position: 'relative' }}
        className="text-primary fw-bold ms-2"
      >
        v{currentVersion}
        {hasNewUpdate && (
          <span className="position-absolute top-0 start-100 translate-middle p-1 bg-danger border border-light rounded-circle"></span>
        )}
      </span>

      {showModal && (
        <div 
          className="modal fade show" 
          id="changelogModal" 
          tabIndex={-1} 
          aria-labelledby="changelogModalLabel" 
          aria-hidden="true" 
          style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.5)' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowModal(false);
          }}
        >
          <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable">
            <div className="modal-content">
              <div className="modal-header bg-light" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h5 className="modal-title m-0" id="changelogModalLabel">
                  <i className="fa fa-gift text-primary me-2"></i> O que há de novo?
                </h5>
                <button 
                  type="button" 
                  className="close" 
                  style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer' }}
                  onClick={() => setShowModal(false)}
                  aria-label="Close"
                >
                  <span aria-hidden="true">&times;</span>
                </button>
              </div>
              <div className="modal-body p-4 text-left">
                {versions.map((v, idx) => (
                  <div key={v.version} className={`mb-4 ${idx !== 0 ? 'opacity-75' : ''}`}>
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <h6 className="fw-bold mb-0">
                        {v.version}
                        {idx === 0 && <span className="badge bg-primary ms-2" style={{marginLeft: '10px'}}>Atual</span>}
                      </h6>
                      <small className="text-muted fw-bold">{v.date.split('-').reverse().join('/')}</small>
                    </div>

                    {v.features && v.features.length > 0 && (
                      <div className="mb-2">
                        <span className="text-success" style={{ fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 800 }}>Novidades</span>
                        <ul className="mb-0 ps-3 mt-1 text-secondary" style={{ fontSize: '0.9rem', textAlign: 'left' }}>
                          {v.features.map((feat, i) => <li key={i}>{feat}</li>)}
                        </ul>
                      </div>
                    )}

                    {v.fixes && v.fixes.length > 0 && (
                      <div>
                        <span className="text-warning" style={{ fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 800 }}>Correções</span>
                        <ul className="mb-0 ps-3 mt-1 text-secondary" style={{ fontSize: '0.9rem', textAlign: 'left' }}>
                          {v.fixes.map((fix, i) => <li key={i}>{fix}</li>)}
                        </ul>
                      </div>
                    )}
                    
                    {idx !== versions.length - 1 && <hr className="mt-3 mb-0" />}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
