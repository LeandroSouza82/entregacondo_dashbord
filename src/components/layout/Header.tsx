import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, Menu, Plus, Settings, Sparkles } from 'lucide-react';
import { TAB_LABELS, type ActiveTab } from './Sidebar';
import { sairDaConta, useUserProfile } from '../../lib/userProfile';

interface HeaderProps {
  activeTab: ActiveTab;
  onOpenMenu: () => void;
  onOpenSettings: () => void;
  onOpenNewDelivery?: () => void;
  onOpenOptimizer?: () => void;
  showActions?: boolean;
}

export function dataPorExtenso(date = new Date()) {
  const texto = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(date);
  // "domingo, 6 de dezembro" → "Domingo, 6 de dezembro"
  return texto.charAt(0).toLocaleUpperCase('pt-BR') + texto.slice(1);
}

/** Topo único de todas as telas: caminho da página, ações principais e menu da conta. */
export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onOpenMenu,
  onOpenSettings,
  onOpenNewDelivery,
  onOpenOptimizer,
  showActions = false,
}) => {
  const perfil = useUserProfile();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const page = TAB_LABELS[activeTab];

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center gap-3 border-b border-[#E5E9F0] bg-white/95 px-4 py-2.5 backdrop-blur sm:px-8">
      <button type="button" onClick={onOpenMenu} aria-label="Abrir menu" className="rounded-lg border border-slate-200 p-2 text-slate-700 lg:hidden">
        <Menu className="h-5 w-5" />
      </button>

      <nav aria-label="Você está em" className="min-w-0 text-[13px] text-slate-500">
        <span className="hidden sm:inline">{page.group}</span>
        <span className="mx-1.5 hidden text-slate-300 sm:inline">/</span>
        <strong className="font-bold text-navy-800">{page.label}</strong>
      </nav>

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        {activeTab !== 'overview' && <span className="hidden text-[13px] font-medium text-slate-500 xl:inline">{dataPorExtenso()}</span>}

        {showActions && onOpenOptimizer && (
          <button
            type="button"
            onClick={onOpenOptimizer}
            className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-bold text-navy-800 hover:bg-slate-50 sm:inline-flex"
          >
            <Sparkles className="h-4 w-4 text-terracotta-600" />
            Roteirizar hoje
          </button>
        )}
        {showActions && onOpenNewDelivery && (
          <button
            type="button"
            onClick={onOpenNewDelivery}
            className="inline-flex items-center gap-2 rounded-lg bg-terracotta-600 px-3.5 py-2 text-[13px] font-bold text-white shadow-sm hover:bg-terracotta-700"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Nova entrega</span>
          </button>
        )}

        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen(value => !value)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex items-center gap-2.5 rounded-xl py-1 pl-1 pr-2 hover:bg-slate-50"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-terracotta-100 text-xs font-bold text-terracotta-700">{perfil.iniciais}</span>
            <span className="hidden flex-col text-left leading-tight md:flex">
              <span className="max-w-40 truncate text-[13px] font-bold text-navy-800">{perfil.nome}</span>
              <span className="text-[11.5px] text-slate-500">Gestor</span>
            </span>
            <ChevronDown className="hidden h-4 w-4 text-slate-400 md:block" />
          </button>
          {menuOpen && (
            <div role="menu" className="absolute right-0 top-full mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-floating">
              <div className="border-b border-slate-100 px-4 py-3">
                <p className="truncate text-sm font-bold text-navy-800">{perfil.nome}</p>
                <p className="truncate text-xs text-slate-500">{perfil.email}</p>
              </div>
              <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onOpenSettings(); }} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                <Settings className="h-4 w-4 text-slate-400" /> Configurações da empresa
              </button>
              <button type="button" role="menuitem" onClick={() => void sairDaConta()} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50">
                <LogOut className="h-4 w-4" /> Sair da conta
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
