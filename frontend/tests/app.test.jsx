import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '../src/i18n/I18nContext';
import { AppRoutes } from '../src/App';
import { computeFileSha256 } from '../src/utils/cryptoClient';

function renderWithRouter(initialRoute = '/', initialLang = 'ta') {
  return render(
    <I18nProvider initialLang={initialLang}>
      <MemoryRouter
        initialEntries={[initialRoute]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <AppRoutes />
      </MemoryRouter>
    </I18nProvider>
  );
}

describe('Namma Evidence Frontend', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    global.fetch = jest.fn();
  });

  test('Language switching between Tamil and English persists in localStorage', () => {
    renderWithRouter('/', 'ta');

    // Tamil hero CTA & emergency banner visible
    expect(screen.getAllByText(/112/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('புதிய தனிப்பட்ட வழக்கு தொடங்கு')).toBeInTheDocument();

    // Switch to English
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(screen.getByText('Start a private case')).toBeInTheDocument();
    expect(window.localStorage.getItem('namma_lang')).toBe('en');

    // Switch back to Tamil
    fireEvent.click(screen.getByRole('button', { name: 'தமிழ்' }));
    expect(screen.getByText('புதிய தனிப்பட்ட வழக்கு தொடங்கு')).toBeInTheDocument();
    expect(window.localStorage.getItem('namma_lang')).toBe('ta');
  });

  test('Quick exit clears session data', () => {
    window.sessionStorage.setItem('namma_session_token', 'secret-jwt');
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    renderWithRouter('/', 'en');

    const exitBtn = screen.getByRole('button', { name: /Quick exit/i });
    fireEvent.click(exitBtn);

    expect(window.sessionStorage.getItem('namma_session_token')).toBeNull();
    errSpy.mockRestore();
  });

  test('Case creation form submits consent & passphrase and shows recovery code warning', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({
        caseId: 'uuid-1',
        caseCode: 'NE-7K4P-92QX',
        recoveryCode: 'NR-ABCD-EFGH-JKLM',
        token: 'jwt-token',
        warning: 'If you lose the passphrase and the recovery code, the case cannot be recovered.'
      })
    });

    renderWithRouter('/create', 'en');

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);

    const passInput = screen.getByLabelText(/Set a strong passphrase/i);
    const confirmInput = screen.getByLabelText(/Confirm passphrase/i);
    fireEvent.change(passInput, { target: { value: 'StrongVictimPass#2026' } });
    fireEvent.change(confirmInput, { target: { value: 'StrongVictimPass#2026' } });

    fireEvent.click(screen.getByRole('button', { name: /Generate Case ID/i }));

    await waitFor(() => {
      expect(screen.getByText('NE-7K4P-92QX')).toBeInTheDocument();
      expect(screen.getByText('NR-ABCD-EFGH-JKLM')).toBeInTheDocument();
      expect(screen.getByText(/cannot be recovered/i)).toBeInTheDocument();
    });
  });

  test('Dashboard loads demo case overview and exports complaint PDF', async () => {
    window.sessionStorage.setItem('namma_session_token', 'demo-jwt');
    window.sessionStorage.setItem(
      'namma_session_case',
      JSON.stringify({ caseId: 'demo-id', caseCode: 'NE-DEMO-2026', isDemo: true })
    );

    global.URL.createObjectURL = jest.fn(() => 'blob:mock-pdf');
    global.URL.revokeObjectURL = jest.fn();

    global.fetch.mockImplementation(async (url) => {
      if (String(url).includes('/api/case/overview')) {
        return {
          ok: true,
          headers: { get: () => 'application/json' },
          json: async () => ({
            case: {
              id: 'demo-id',
              caseCode: 'NE-DEMO-2026',
              isDemo: true,
              lastIntegrityStatus: 'verified',
              lastIntegrityCheckAt: '2026-12-06T12:00:00Z'
            },
            counts: { incidents: 1, evidence: 2, verifiedEvidence: 2, events: 3 },
            checklist: { consentRecorded: true, incidentDescribed: true }
          })
        };
      }
      if (String(url).includes('/api/documents/complaint/pdf')) {
        return {
          ok: true,
          headers: { get: () => 'application/pdf' },
          blob: async () => new Blob(['%PDF-1.3'], { type: 'application/pdf' })
        };
      }
      return {
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({ documents: {} })
      };
    });

    renderWithRouter('/case', 'en');

    await waitFor(() => {
      expect(screen.getByText('NE-DEMO-2026')).toBeInTheDocument();
      expect(screen.getByText(/SYNTHETIC DEMO CASE/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: /Complaint/i }));
    const exportBtn = await screen.findByRole('button', { name: /Export Complaint PDF/i });
    fireEvent.click(exportBtn);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/documents/complaint/pdf',
        expect.objectContaining({ method: 'GET' })
      );
    });
  });

  test('computeFileSha256 computes valid 64-char hex digest via Web Crypto', async () => {
    const file = {
      arrayBuffer: async () => new TextEncoder().encode('namma-evidence-sample').buffer
    };
    const hash = await computeFileSha256(file);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
  });
});
