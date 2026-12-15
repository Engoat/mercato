// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";

beforeEach(() => {
  localStorage.clear();
  // Fast mode: no dice or pawn animation, so every action shows at once.
  localStorage.setItem("mercato.rapide", "1");
});

afterEach(cleanup);

function startTwoPlayerGame() {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: /Coup d'envoi/ }));
}

describe("écran d'accueil", () => {
  it("propose une nouvelle partie à deux joueurs par défaut", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Nouvelle partie" })).toBeTruthy();
    expect(screen.getByLabelText("Nom du joueur 1")).toBeTruthy();
    expect(screen.getByLabelText("Nom du joueur 2")).toBeTruthy();
  });

  it("refuse deux joueurs du même nom", () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText("Nom du joueur 1"), { target: { value: "Ana" } });
    fireEvent.change(screen.getByLabelText("Nom du joueur 2"), { target: { value: "ana" } });
    expect(screen.getByText("Deux joueurs ont le même nom.")).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: /Coup d'envoi/ }).disabled).toBe(true);
  });

  it("refuse un fichier importé qui n'est pas une partie", async () => {
    const { container } = render(<App />);
    const input = container.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error("file input missing");
    const file = new File(['{"version": 2}'], "partie.json", { type: "application/json" });
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByText("Ce fichier n'est pas une partie de Mercato.")).toBeTruthy();
  });
});

describe("partie", () => {
  it("démarre, sauvegarde et laisse lancer les dés", async () => {
    startTwoPlayerGame();
    const roll = await screen.findByRole("button", { name: /Lancer les dés/ });
    expect(localStorage.getItem("mercato.partie")).not.toBeNull();
    const before = localStorage.getItem("mercato.partie");
    fireEvent.click(roll);
    await vi.waitFor(() => expect(localStorage.getItem("mercato.partie")).not.toBe(before));
  });

  it("se reprend depuis l'accueil après avoir quitté", async () => {
    startTwoPlayerGame();
    await screen.findByRole("button", { name: /Lancer les dés/ });
    cleanup();
    render(<App />);
    const resume = screen.getByText("Une partie est en cours").closest("div");
    expect(resume).toBeTruthy();
    if (resume)
      expect(within(resume.parentElement ?? resume).getAllByRole("button").length).toBeGreaterThan(0);
  });

  it("ouvre la fiche d'une case et la ferme avec Échap", async () => {
    startTwoPlayerGame();
    await screen.findByRole("button", { name: /Lancer les dés/ });
    const space = screen.getAllByRole("button").find((button) => /Droits TV|Départ/.test(button.textContent));
    if (!space) throw new Error("start space not found");
    fireEvent.click(space);
    expect(await screen.findByRole("dialog")).toBeTruthy();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("raccourcis et fenêtres de gestion", () => {
  it("lance les dés avec la barre d'espace", async () => {
    startTwoPlayerGame();
    await screen.findByRole("button", { name: /Lancer les dés/ });
    const before = localStorage.getItem("mercato.partie");
    fireEvent.keyDown(document.body, { key: " ", code: "Space" });
    await vi.waitFor(() => expect(localStorage.getItem("mercato.partie")).not.toBe(before));
  });

  it.each(["Propriétés", "Échange", "Prêts", "Parts"])("ouvre et ferme la fenêtre %s", async (label) => {
    startTwoPlayerGame();
    await screen.findByRole("button", { name: /Lancer les dés/ });
    const nav = screen.getByRole("navigation", { name: /Gestion de/ });
    fireEvent.click(within(nav).getByRole("button", { name: new RegExp(label) }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Fermer" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
