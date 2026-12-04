// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TroubleCodesScreen } from '../TroubleCodesScreen';
import { fakeCar } from './fakeCar';

afterEach(cleanup);

describe('TroubleCodesScreen', () => {
  it('asks to connect when there is no connection', () => {
    render(<TroubleCodesScreen />);
    expect(screen.getByText(/Connect to the car/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Read codes' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('reads, explains, and clears only after confirming', async () => {
    const car = fakeCar(['P0302', 'P0457'], ['P0128']);
    render(<TroubleCodesScreen sendCommand={car.send} />);
    fireEvent.click(screen.getByRole('button', { name: 'Read codes' }));

    expect(await screen.findByText('3 codes found.')).toBeTruthy();
    expect(screen.getByText('Cylinder 2 misfire detected')).toBeTruthy();
    expect(screen.getByText(/EVAP leak: fuel cap/)).toBeTruthy();
    expect(screen.getByText(/Freeze frame: what the engine was doing when P0302/)).toBeTruthy();
    // Misfire (Important) sorts before the gas cap (Minor).
    const codes = screen.getAllByText(/^P0\d{3}$/).map((el) => el.textContent);
    expect(codes).toEqual(['P0302', 'P0128', 'P0457']);

    fireEvent.click(screen.getByRole('button', { name: 'Clear codes' }));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(car.sent).not.toContain('04');

    fireEvent.click(screen.getByRole('button', { name: 'Clear codes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, clear codes' }));
    expect(await screen.findByText('No trouble codes.')).toBeTruthy();
    expect(car.sent).toContain('04');
    expect(screen.getByText(/Codes cleared/)).toBeTruthy();
  });

  it('shows adapter errors', async () => {
    render(<TroubleCodesScreen sendCommand={async () => 'UNABLE TO CONNECT'} />);
    fireEvent.click(screen.getByRole('button', { name: 'Read codes' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
