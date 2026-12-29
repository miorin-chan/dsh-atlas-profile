/** DSH map surfaces, unified 8-purpose taxonomy and bundled fallback metadata for Atlas plugins. */

import type { LocalizedText, ParsedLandmark } from './contract.js'
import { pickText } from './contract.js'

const SURFACES = [
  'sidebar-list', 'sidebar-bottom', 'titlebar', 'chat', 'composer', 'right', 'pages', 'mobile', 'none',
] as const
export type SurfaceId = typeof SURFACES[number]

export const NON_CANVAS_SURFACES: readonly SurfaceId[] = ['pages', 'mobile', 'none']

const isSurface = (value: unknown): value is SurfaceId => (SURFACES as readonly unknown[]).includes(value)

/** Normalize declared surface strings: unknown values degrade to `none`, keeping order and uniqueness. */
export function normalizeSurfaces(raw: readonly string[]): SurfaceId[] {
  const seen = new Set<SurfaceId>()
  for (const entry of raw) {
    const id: SurfaceId = isSurface(entry) ? entry : 'none'
    seen.add(id)
  }
  return seen.size ? [...seen] : ['none']
}

const SURFACE_LABELS: Readonly<Record<SurfaceId, LocalizedText>> = {
  'sidebar-list': {
    en: 'Sidebar list', zh: '侧栏列表', ja: 'サイドバー一覧', de: 'Seitenleiste',
    es: 'Lista lateral', fr: 'Liste latérale', pt: 'Lista lateral', ru: 'Список панели',
  },
  'sidebar-bottom': {
    en: 'Sidebar bottom', zh: '侧栏底部', ja: 'サイドバー下部', de: 'Seitenleiste unten',
    es: 'Pie lateral', fr: 'Bas du volet', pt: 'Rodapé lateral', ru: 'Низ панели',
  },
  titlebar: {
    en: 'Title bar', zh: '标题栏', ja: 'タイトルバー', de: 'Titelleiste',
    es: 'Barra de título', fr: 'Barre de titre', pt: 'Barra de título', ru: 'Заголовок',
  },
  chat: {
    en: 'Conversation', zh: '对话', ja: '会話', de: 'Unterhaltung',
    es: 'Conversación', fr: 'Conversation', pt: 'Conversa', ru: 'Диалог',
  },
  composer: {
    en: 'Message box', zh: '输入框', ja: '入力欄', de: 'Eingabefeld',
    es: 'Campo de mensaje', fr: 'Zone de saisie', pt: 'Campo de mensagem', ru: 'Поле ввода',
  },
  right: {
    en: 'Right panel', zh: '右栏', ja: '右パネル', de: 'Rechtes Panel',
    es: 'Panel derecho', fr: 'Panneau droit', pt: 'Painel direito', ru: 'Правая панель',
  },
  pages: {
    en: 'Settings & Plugins', zh: '设置与插件页', ja: '設定・プラグイン', de: 'Einstellungen & Plugins',
    es: 'Ajustes y complementos', fr: 'Paramètres et plugins', pt: 'Configurações e plug-ins', ru: 'Настройки и плагины',
  },
  mobile: {
    en: 'Phone', zh: '手机', ja: 'スマートフォン', de: 'Smartphone',
    es: 'Móvil', fr: 'Téléphone', pt: 'Celular', ru: 'Телефон',
  },
  none: {
    en: 'No fixed spot', zh: '不占位置', ja: '特定位置なし', de: 'Ohne festen Platz',
    es: 'Sin ubicación fija', fr: 'Sans emplacement fixe', pt: 'Sem local fixo', ru: 'Без места на экране',
  },
}

export function surfaceLabels(locale: string): Record<SurfaceId, string> {
  return Object.fromEntries(SURFACES.map(id => [id, pickText(SURFACE_LABELS[id], locale)])) as Record<SurfaceId, string>
}

const PURPOSE_PREFIX = '@miorin/dsh-atlas-profile#'
export const PURPOSE_GROUPS: readonly { id: string; order: number; title: LocalizedText }[] = [
  {
    id: 'sessions', order: 10,
    title: { en: 'Sessions', zh: '会话整理', ja: 'セッションの整理', de: 'Sitzungen', es: 'Sesiones', fr: 'Sessions', pt: 'Sessões', ru: 'Сеансы' },
  },
  {
    id: 'writing', order: 20,
    title: { en: 'Writing', zh: '输入与写作', ja: '入力と執筆', de: 'Eingabe und Schreiben', es: 'Escritura', fr: 'Saisie et rédaction', pt: 'Escrita', ru: 'Ввод и письмо' },
  },
  {
    id: 'voice', order: 25,
    title: { en: 'Voice and text processing', zh: '语音与文字处理', ja: '音声とテキスト処理', de: 'Sprache und Textverarbeitung', es: 'Voz y procesamiento de texto', fr: 'Voix et traitement du texte', pt: 'Voz e processamento de texto', ru: 'Голос и обработка текста' },
  },
  {
    id: 'workspace', order: 30,
    title: { en: 'Workspaces and files', zh: '工作区与文件', ja: 'ワークスペースとファイル', de: 'Arbeitsbereiche und Dateien', es: 'Espacios de trabajo y archivos', fr: 'Espaces de travail et fichiers', pt: 'Espaços de trabalho e arquivos', ru: 'Рабочие области и файлы' },
  },
  {
    id: 'activity', order: 40,
    title: { en: 'Activity and alerts', zh: '动态与提醒', ja: 'アクティビティと通知', de: 'Aktivität und Hinweise', es: 'Actividad y avisos', fr: 'Activité et alertes', pt: 'Atividade e alertas', ru: 'Активность и уведомления' },
  },
  {
    id: 'layout', order: 50,
    title: { en: 'Layout and appearance', zh: '布局与外观', ja: 'レイアウトと外観', de: 'Layout und Darstellung', es: 'Diseño y aspecto', fr: 'Disposition et apparence', pt: 'Layout e aparência', ru: 'Интерфейс и оформление' },
  },
  {
    id: 'shortcuts', order: 60,
    title: { en: 'Shortcuts and touch', zh: '快捷键与触控', ja: 'ショートカットとタッチ操作', de: 'Tastenkürzel und Gesten', es: 'Atajos y gestos', fr: 'Raccourcis et gestes', pt: 'Atalhos e gestos', ru: 'Сочетания клавиш и жесты' },
  },
  {
    id: 'agents', order: 70,
    title: { en: 'Models and agents', zh: '模型与智能体', ja: 'モデルとエージェント', de: 'Modelle und Agenten', es: 'Modelos y agentes', fr: 'Modèles et agents', pt: 'Modelos e agentes', ru: 'Модели и агенты' },
  },
  {
    id: 'plugins', order: 80,
    title: { en: 'Plugin management', zh: '插件管理', ja: 'プラグイン管理', de: 'Plugin-Verwaltung', es: 'Gestión de complementos', fr: 'Gestion des plugins', pt: 'Gerenciamento de plug-ins', ru: 'Управление плагинами' },
  },
]

const UNIFIED_GROUP_IDS = new Set(PURPOSE_GROUPS.map(g => `${PURPOSE_PREFIX}${g.id}`))

const LEGACY_GROUP_MAP: Readonly<Record<string, string>> = {
  '@miorin/dsh-atlas-profile#find': '@miorin/dsh-atlas-profile#sessions',
  '@miorin/dsh-atlas-profile#continue': '@miorin/dsh-atlas-profile#sessions',
  '@miorin/dsh-atlas-profile#notify': '@miorin/dsh-atlas-profile#activity',
  '@miorin/dsh-atlas-profile#input': '@miorin/dsh-atlas-profile#writing',
  '@miorin/dsh-atlas-profile#read': '@miorin/dsh-atlas-profile#workspace',
  '@miorin/dsh-atlas-profile#assistant': '@miorin/dsh-atlas-profile#agents',
  '@miorin/dsh-atlas-profile#plugin': '@miorin/dsh-atlas-profile#plugins',
  '@miorin/dsh-atlas-profile#misc': '@miorin/dsh-atlas-profile#shortcuts',
}

/** Authoritative fallback surfaces and unified purpose for every Atlas series package. */
const SERIES_META: Readonly<Record<string, { purpose: string; surfaces: readonly SurfaceId[] }>> = {
  // sessions
  '@miorin/dsh-session-title-history': { purpose: 'sessions', surfaces: ['sidebar-list'] },
  '@miorin/dsh-session-draft': { purpose: 'sessions', surfaces: ['sidebar-list'] },
  '@miorin/dsh-session-unread': { purpose: 'sessions', surfaces: ['sidebar-list'] },
  '@miorin/dsh-session-last-interaction': { purpose: 'sessions', surfaces: ['sidebar-list'] },
  '@miorin/dsh-session-list-toggle': { purpose: 'sessions', surfaces: ['sidebar-list'] },
  '@miorin/dsh-auto-pin-session': { purpose: 'sessions', surfaces: ['sidebar-list'] },
  '@miorin/dsh-watched-sessions': { purpose: 'sessions', surfaces: ['sidebar-list'] },
  '@miorin/dsh-archived-session-viewer': { purpose: 'sessions', surfaces: ['sidebar-list'] },
  '@miorin/dsh-session-caesura': { purpose: 'sessions', surfaces: ['chat'] },
  '@miorin/dsh-session-distill': { purpose: 'sessions', surfaces: ['chat'] },
  '@miorin/dsh-session-rewind': { purpose: 'sessions', surfaces: ['chat', 'composer'] },
  '@miorin/dsh-session-workspace-label': { purpose: 'sessions', surfaces: ['sidebar-list'] },
  '@miorin/dsh-file-based-context-continuation': { purpose: 'sessions', surfaces: ['chat', 'right'] },
  '@miorin/dsh-relative-turn-time': { purpose: 'sessions', surfaces: ['chat'] },
  // writing
  '@miorin/dsh-quick-phrases': { purpose: 'writing', surfaces: ['composer'] },
  '@miorin/dsh-session-mention': { purpose: 'writing', surfaces: ['chat', 'composer'] },
  '@miorin/dsh-composer-queue-indicator': { purpose: 'writing', surfaces: ['composer'] },
  '@miorin/dsh-composer-scroll-contain': { purpose: 'writing', surfaces: ['composer'] },
  '@miorin/dsh-message-translate': { purpose: 'writing', surfaces: ['chat'] },
  '@miorin/dsh-next-actions': { purpose: 'writing', surfaces: ['chat', 'composer'] },
  // voice
  '@miorin/dsh-qwen3-asr': { purpose: 'voice', surfaces: ['composer'] },
  '@miorin/dsh-dictation-refine': { purpose: 'voice', surfaces: ['composer'] },
  '@miorin/dsh-draft-glossary': { purpose: 'voice', surfaces: ['composer'] },
  '@miorin/dsh-desktop-input': { purpose: 'voice', surfaces: ['none', 'pages'] },
  // workspace
  '@miorin/dsh-preview-file-navigation': { purpose: 'workspace', surfaces: ['sidebar-list', 'right'] },
  '@miorin/dsh-workspace-switcher': { purpose: 'workspace', surfaces: ['none'] },
  '@miorin/dsh-workspace-title-badge': { purpose: 'workspace', surfaces: ['titlebar'] },
  '@miorin/dsh-workspace-after-archive': { purpose: 'workspace', surfaces: ['none'] },
  '@miorin/dsh-sideby-note': { purpose: 'workspace', surfaces: ['right', 'titlebar'] },
  '@miorin/dsh-resonance': { purpose: 'workspace', surfaces: ['right', 'chat'] },
  '@miorin/dsh-mermaid-render': { purpose: 'workspace', surfaces: ['chat', 'right'] },
  '@miorin/dsh-iceberg': { purpose: 'workspace', surfaces: ['right'] },
  '@miorin/dsh-repo-atelier': { purpose: 'workspace', surfaces: ['right'] },
  '@miorin/dsh-macos-window-projection': { purpose: 'workspace', surfaces: ['right'] },
  // activity
  '@miorin/dsh-activity-hub': { purpose: 'activity', surfaces: ['sidebar-bottom'] },
  '@miorin/dsh-approval-inbox': { purpose: 'activity', surfaces: ['sidebar-bottom'] },
  '@miorin/dsh-question-inbox': { purpose: 'activity', surfaces: ['sidebar-bottom', 'composer'] },
  '@miorin/dsh-background-jobs-sidebar': { purpose: 'activity', surfaces: ['sidebar-bottom'] },
  '@miorin/dsh-collapsed-sidebar-status': { purpose: 'activity', surfaces: ['titlebar'] },
  '@miorin/dsh-session-sounds': { purpose: 'activity', surfaces: ['none'] },
  '@miorin/dsh-whale-post': { purpose: 'activity', surfaces: ['sidebar-bottom', 'chat'] },
  '@miorin/dsh-peak-clock': { purpose: 'activity', surfaces: ['sidebar-bottom'] },
  // layout
  '@miorin/dsh-aggressive-sidebar': { purpose: 'layout', surfaces: ['right'] },
  '@miorin/dsh-compact-topbar': { purpose: 'layout', surfaces: ['titlebar', 'mobile'] },
  '@miorin/dsh-subtle-sidebar': { purpose: 'layout', surfaces: ['sidebar-list'] },
  '@miorin/dsh-sidebar-brand': { purpose: 'layout', surfaces: ['sidebar-list'] },
  '@miorin/dsh-hide-signed-in-card': { purpose: 'layout', surfaces: ['sidebar-bottom', 'pages'] },
  '@miorin/dsh-claudelike-ui': { purpose: 'layout', surfaces: ['none'] },
  '@miorin/dsh-first-message-motion': { purpose: 'layout', surfaces: ['none'] },
  '@miorin/dsh-reduce-motion': { purpose: 'layout', surfaces: ['none'] },
  '@miorin/dsh-session-fade': { purpose: 'layout', surfaces: ['chat'] },
  // shortcuts
  '@miorin/dsh-close-shortcuts': { purpose: 'shortcuts', surfaces: ['none'] },
  '@miorin/dsh-sidebar-shortcut-swap': { purpose: 'shortcuts', surfaces: ['pages', 'none'] },
  '@miorin/dsh-quiet-context-menu': { purpose: 'shortcuts', surfaces: ['none'] },
  '@miorin/dsh-mobile-swipe-back': { purpose: 'shortcuts', surfaces: ['mobile'] },
  '@miorin/dsh-mobile-composer-collapse': { purpose: 'shortcuts', surfaces: ['composer'] },
  '@miorin/dsh-mobile-composer-focus': { purpose: 'shortcuts', surfaces: ['composer'] },
  '@miorin/dsh-mobile-full-sidebar': { purpose: 'shortcuts', surfaces: ['mobile'] },
  '@miorin/dsh-ios-top-clearance': { purpose: 'shortcuts', surfaces: ['mobile'] },
  // agents
  '@miorin/dsh-model-presets': { purpose: 'agents', surfaces: ['composer'] },
  '@miorin/dsh-agent-preset-switch': { purpose: 'agents', surfaces: ['titlebar', 'composer'] },
  '@miorin/dsh-workspace-default-preset': { purpose: 'agents', surfaces: ['pages', 'titlebar'] },
  '@miorin/dsh-acp-agents': { purpose: 'agents', surfaces: ['composer', 'chat'] },
  '@miorin/dsh-byo-service-hosts': { purpose: 'agents', surfaces: ['chat', 'pages'] },
  // plugins
  '@miorin/dsh-atlas-profile': { purpose: 'plugins', surfaces: ['pages'] },
  '@miorin/dsh-plugin-search': { purpose: 'plugins', surfaces: ['pages'] },
  '@miorin/dsh-plugin-entry': { purpose: 'plugins', surfaces: ['pages'] },
  '@miorin/dsh-plugin-panel-toggle': { purpose: 'plugins', surfaces: ['none'] },
  '@miorin/dsh-plugin-tab-order': { purpose: 'plugins', surfaces: ['pages'] },
  '@miorin/dsh-plugin-security-audit': { purpose: 'plugins', surfaces: ['pages'] },
  '@miorin/dsh-atlas-dev': { purpose: 'plugins', surfaces: ['pages'] },
}

export function fallbackSurfacesOf(owner: string): SurfaceId[] {
  const found = SERIES_META[owner]?.surfaces
  return found ? [...found] : ['none']
}

/** Resolve any unified group, known series package purpose, or legacy Profile group ID into the 8-purpose taxonomy. */
export function canonicalGroup(group: string | undefined, owner: string): string | undefined {
  if (group && UNIFIED_GROUP_IDS.has(group)) return group
  const meta = SERIES_META[owner]
  if (meta) return `${PURPOSE_PREFIX}${meta.purpose}`
  if (group && Object.hasOwn(LEGACY_GROUP_MAP, group)) return LEGACY_GROUP_MAP[group]
  return group
}

interface LandmarkSpec { text: LocalizedText; anchor?: string; when?: LocalizedText }

const BUNDLED_LANDMARKS: Readonly<Record<string, LandmarkSpec>> = {
  '@miorin/dsh-activity-hub#surface': {
    anchor: 'activity-hub',
    text: {
      en: 'Bottom of the left sidebar. Pending approvals, questions and background jobs gather here.',
      zh: '左侧栏底部。待审批、待答复和后台任务都汇总在这里。',
      ja: '左サイドバーの下部。承認待ち、回答待ち、バックグラウンドタスクがここに集まります。',
      de: 'Unten in der linken Seitenleiste. Freigaben, offene Fragen und Hintergrundaufgaben erscheinen hier.',
      es: 'Al pie de la barra lateral izquierda. Aquí se reúnen aprobaciones, preguntas y tareas en segundo plano.',
      fr: 'En bas du volet gauche. Approbations, questions et tâches en arrière-plan s’y rassemblent.',
      pt: 'Na parte inferior da barra lateral esquerda. Aprovações, perguntas e tarefas em segundo plano aparecem aqui.',
      ru: 'Внизу левой боковой панели. Здесь собираются одобрения, вопросы и фоновые задачи.',
    },
  },
  '@miorin/dsh-approval-inbox#inbox': {
    anchor: 'activity-hub',
    text: {
      en: 'Inside Activity hub at the bottom of the sidebar. Approve or reject tool requests in place.',
      zh: '在侧栏底部的「中控台」中，原地拒绝或允许各会话的工具审批请求。',
      ja: 'サイドバー下部のアクティビティハブ内で、ツール承認依頼をその場で処理できます。',
      de: 'In der Aktivitätszentrale unten in der Seitenleiste. Tool-Anfragen lassen sich direkt beantworten.',
      es: 'En el Centro de actividad al pie de la barra lateral. Gestione las aprobaciones sin cambiar de sesión.',
      fr: 'Dans le Centre d’activité en bas du volet gauche. Répondez sur place aux demandes d’outils.',
      pt: 'Na Central de atividades na base da barra lateral. Aprove ou recuse solicitações no local.',
      ru: 'В Центре активности внизу боковой панели. Одобряйте или отклоняйте запросы на месте.',
    },
  },
  '@miorin/dsh-question-inbox#inbox': {
    anchor: 'activity-hub',
    text: {
      en: 'In Activity hub or below the message box. Answer agent questions without leaving your draft.',
      zh: '在侧栏底部「中控台」或输入框下方，不打断输入直接回答智能体提问。',
      ja: 'アクティビティハブまたは入力欄の下に表示され、入力を止めずに回答できます。',
      de: 'In der Aktivitätszentrale oder unter dem Eingabefeld. Beantworten Sie Rückfragen ohne Unterbrechung.',
      es: 'En el Centro de actividad o bajo el campo de mensaje, sin interrumpir su borrador.',
      fr: 'Dans le Centre d’activité ou sous la zone de saisie, sans interrompre votre rédaction.',
      pt: 'Na Central de atividades ou abaixo do campo de mensagem, sem interromper sua digitação.',
      ru: 'В Центре активности или под полем ввода — отвечайте на вопросы, не прерывая набор.',
    },
  },
  '@miorin/dsh-background-jobs-sidebar#inbox': {
    anchor: 'activity-hub',
    text: {
      en: 'In Activity hub at the bottom of the sidebar. Lists running background jobs from all sessions.',
      zh: '在侧栏底部「中控台」中实时查看所有会话的后台任务。',
      ja: 'サイドバー下部のアクティビティハブに、全セッションのバックグラウンドタスクが並びます。',
      de: 'In der Aktivitätszentrale unten in der Seitenleiste. Zeigt laufende Hintergrundaufgaben aller Sitzungen.',
      es: 'En el Centro de actividad al pie de la barra lateral. Lista las tareas en segundo plano en curso.',
      fr: 'Dans le Centre d’activité en bas du volet gauche. Affiche les tâches en arrière-plan en cours.',
      pt: 'Na Central de atividades na base da barra lateral. Lista as tarefas em segundo plano ativas.',
      ru: 'В Центре активности внизу боковой панели. Показывает фоновые задачи всех сеансов.',
    },
  },
  '@miorin/dsh-collapsed-sidebar-status#enabled': {
    anchor: 'collapsed-sidebar-status',
    text: {
      en: 'Collapse the left sidebar to see running, waiting and completed session counts in the title bar.',
      zh: '收起左侧栏后，标题栏左侧会出现运行中、待处理和已完成会话计数。',
      ja: '左サイドバーを折りたたむと、タイトルバーに状態別のセッション数が表示されます。',
      de: 'Klappen Sie die linke Seitenleiste ein, um die Sitzungszahlen nach Status in der Titelleiste zu sehen.',
      es: 'Contraiga la barra lateral izquierda para ver el recuento de sesiones por estado en la barra de título.',
      fr: 'Repliez le volet gauche pour afficher dans la barre de titre le nombre de sessions par état.',
      pt: 'Recolha a barra lateral esquerda para ver na barra de título as contagens de sessões por status.',
      ru: 'Сверните левую боковую панель, чтобы видеть в заголовке число сеансов по статусам.',
    },
    when: {
      en: 'Visible when the left sidebar is collapsed', zh: '收起左侧栏后可见', ja: '左サイドバーを折りたたむと表示',
      de: 'Sichtbar bei eingeklappter Seitenleiste', es: 'Visible con la barra lateral contraída',
      fr: 'Visible quand le volet gauche est replié', pt: 'Visível com a barra lateral recolhida', ru: 'Видно при свёрнутой левой панели',
    },
  },
  '@miorin/dsh-session-title-history#enabled': {
    anchor: 'sidebar-list',
    text: {
      en: 'Open the ⋯ menu of any session in the sidebar list and choose Title history to inspect or restore earlier titles.',
      zh: '在侧栏列表中打开任一会话的「⋯」菜单 → 标题历史，一键恢复旧标题。',
      ja: 'サイドバー一覧で任意のセッションの「⋯」メニューからタイトル履歴を開き、過去のタイトルに戻せます。',
      de: 'Öffnen Sie in der Seitenleiste im ⋯-Menü einer Sitzung den Titelverlauf, um frühere Titel wiederherzustellen.',
      es: 'En la lista lateral, abra el menú ⋯ de cualquier sesión y elija Historial de títulos para recuperar uno anterior.',
      fr: 'Dans la liste latérale, ouvrez le menu ⋯ d’une session puis Historique des titres pour rétablir un ancien titre.',
      pt: 'Na lista lateral, abra o menu ⋯ de qualquer sessão e acesse o Histórico de títulos para restaurar um título anterior.',
      ru: 'В списке боковой панели откройте меню ⋯ любого сеанса и выберите «История заголовков», чтобы вернуть прежнее название.',
    },
  },
  '@miorin/dsh-workspace-switcher#enabled': {
    text: {
      en: 'Press Mod+K to search sessions by current or past titles, or Mod+Shift+K to browse the workspace tree.',
      zh: '按 Mod+K 用新旧标题搜索会话，按 Mod+Shift+K 打开工作区树。',
      ja: 'Mod+K で新旧のタイトルからセッションを検索し、Mod+Shift+K でワークスペースツリーを開きます。',
      de: 'Mit Mod+K Sitzungen nach aktuellen oder früheren Titeln suchen, mit Mod+Shift+K den Arbeitsbereichsbaum öffnen.',
      es: 'Pulse Mod+K para buscar sesiones por títulos actuales o anteriores, o Mod+Shift+K para abrir el árbol de espacios de trabajo.',
      fr: 'Appuyez sur Mod+K pour chercher une session par titre actuel ou ancien, ou sur Mod+Shift+K pour ouvrir l’arborescence des espaces de travail.',
      pt: 'Pressione Mod+K para buscar sessões por títulos atuais ou anteriores, ou Mod+Shift+K para abrir a árvore de espaços de trabalho.',
      ru: 'Нажмите Mod+K, чтобы искать сеансы по текущим и прежним заголовкам, или Mod+Shift+K, чтобы открыть дерево рабочих областей.',
    },
  },
  '@miorin/dsh-workspace-title-badge#enabled': {
    anchor: 'workspace-title-badge',
    text: {
      en: 'The current session’s workspace appears as a badge right beside the session title.',
      zh: '会话标题旁会显示所属工作区标签。',
      ja: 'セッションタイトルの横に所属ワークスペースのバッジが表示されます。',
      de: 'Der Arbeitsbereich der Sitzung erscheint als Kennzeichnung neben dem Titel.',
      es: 'El espacio de trabajo aparece como una etiqueta junto al título de la sesión.',
      fr: 'L’espace de travail s’affiche sous forme de badge à côté du titre de la session.',
      pt: 'O espaço de trabalho aparece como uma etiqueta ao lado do título da sessão.',
      ru: 'Рабочая область отображается в виде метки рядом с заголовком сеанса.',
    },
  },
  '@miorin/dsh-session-workspace-label#enabled': {
    anchor: 'sidebar-list',
    text: {
      en: 'When the sidebar shows a single flat session list, workspace and time appear below each title.',
      zh: '侧栏按「单列表」显示会话时，每个标题下方会显示所属工作区与时间。',
      ja: 'サイドバーを単一リスト表示にすると、各タイトルの下にワークスペースと時刻が表示されます。',
      de: 'In der gemeinsamen Sitzungsliste erscheinen Arbeitsbereich und Zeit unter jedem Titel.',
      es: 'En la lista única de sesiones, el espacio de trabajo y la hora aparecen bajo cada título.',
      fr: 'Dans la liste unique des sessions, l’espace de travail et l’heure apparaissent sous chaque titre.',
      pt: 'Na lista única de sessões, o espaço de trabalho e o horário aparecem sob cada título.',
      ru: 'В едином списке сеансов рабочая область и время отображаются под каждым заголовком.',
    },
  },
  '@miorin/dsh-session-list-toggle#enabled': {
    anchor: 'sidebar-list',
    text: {
      en: 'Click the Workspaces or Sessions heading in the sidebar to switch between All, Collapsed and Needs attention.',
      zh: '点击侧栏的「工作区」或「会话」标题，在「全部」「收起」「需关注」间切换。',
      ja: 'サイドバーの「ワークスペース」または「セッション」の見出しをクリックして表示モードを切り替えます。',
      de: 'Klicken Sie in der Seitenleiste auf die Überschrift, um zwischen Alle, Eingeklappt und Handlungsbedarf zu wechseln.',
      es: 'Haga clic en el encabezado de la barra lateral para alternar entre Todas, Contraída y Requieren atención.',
      fr: 'Cliquez sur le titre dans le volet gauche pour basculer entre Toutes, Repliée et À suivre.',
      pt: 'Clique no título da barra lateral para alternar entre Todas, Recolhida e Exigem atenção.',
      ru: 'Нажмите заголовок на боковой панели, чтобы переключаться между «Все», «Свёрнут» и «Требуют внимания».',
    },
  },
  '@miorin/dsh-session-list-toggle#default-view': {
    anchor: 'sidebar-list',
    text: {
      en: 'Your default sidebar list view is saved. Click the sidebar heading anytime to switch temporarily.',
      zh: '会话列表默认视图已保存；平时点侧栏标题仍可临时切换。',
      ja: 'セッション一覧の既定表示を保存しました。見出しをクリックすればいつでも一時的に切り替えられます。',
      de: 'Ihre Standardansicht ist gespeichert. Ein Klick auf die Überschrift wechselt sie jederzeit vorübergehend.',
      es: 'Se guardó la vista predeterminada. Haga clic en el encabezado para cambiarla temporalmente.',
      fr: 'La vue par défaut est enregistrée. Cliquez sur l’en-tête pour la changer temporairement.',
      pt: 'A visualização padrão foi salva. Clique no cabeçalho quando quiser alternar temporariamente.',
      ru: 'Вид списка по умолчанию сохранён. Нажимайте заголовок панели для временного переключения.',
    },
  },
  '@miorin/dsh-archived-session-viewer#enabled': {
    anchor: 'sidebar-list',
    text: {
      en: 'Read archived sessions directly from the sidebar, search results or session menu without unarchiving.',
      zh: '在侧栏、搜索结果或会话菜单中直接查看归档会话，无需取消归档。',
      ja: 'サイドバー、検索結果、セッションメニューからアーカイブ解除せずに会話を読めます。',
      de: 'Öffnen Sie archivierte Sitzungen direkt über Seitenleiste, Suche oder Menü ohne Wiederherstellung.',
      es: 'Lea sesiones archivadas desde la barra lateral, la búsqueda o el menú sin desarchivarlas.',
      fr: 'Lisez les sessions archivées depuis le volet, la recherche ou le menu sans les désarchiver.',
      pt: 'Leia sessões arquivadas pela barra lateral, busca ou menu sem precisar desarquivá-las.',
      ru: 'Открывайте архивные сеансы из боковой панели, поиска или меню без восстановления из архива.',
    },
  },
  '@miorin/dsh-workspace-after-archive#enabled': {
    text: {
      en: 'Archiving the current session automatically starts a new conversation in the same workspace.',
      zh: '归档当前会话后，自动在原工作区打开新对话。',
      ja: '現在のセッションをアーカイブすると、同じワークスペースで新しい会話が自動で開きます。',
      de: 'Nach dem Archivieren der aktuellen Sitzung öffnet sich automatisch eine neue im selben Arbeitsbereich.',
      es: 'Al archivar la sesión actual, se abre automáticamente una conversación nueva en el mismo espacio.',
      fr: 'Après archivage de la session en cours, une nouvelle conversation s’ouvre dans le même espace.',
      pt: 'Ao arquivar a sessão atual, uma nova conversa se abre automaticamente no mesmo espaço de trabalho.',
      ru: 'После архивации текущего сеанса автоматически открывается новый в той же рабочей области.',
    },
    when: {
      en: 'Takes effect when archiving a session', zh: '归档会话时生效', ja: 'アーカイブ時に動作',
      de: 'Wirkt beim Archivieren einer Sitzung', es: 'Actúa al archivar una sesión',
      fr: 'S’applique lors de l’archivage', pt: 'Atua ao arquivar uma sessão', ru: 'Срабатывает при архивации сеанса',
    },
  },
  '@miorin/dsh-aggressive-sidebar#wide-layout': {
    anchor: 'right-panel',
    text: {
      en: 'Open a file or preview in a wide window to see the right panel expand in your chosen layout.',
      zh: '在宽窗口打开文件或预览时，右侧栏会按你选的布局展开。',
      ja: '広いウィンドウでファイルやプレビューを開くと、選んだ配置で右パネルが広がります。',
      de: 'Öffnen Sie eine Datei oder Vorschau in einem breiten Fenster, um das gewählte Layout zu sehen.',
      es: 'Abra un archivo o vista previa en una ventana ancha para ver el diseño elegido del panel derecho.',
      fr: 'Ouvrez un fichier ou un aperçu dans une fenêtre large pour voir le panneau droit dans cette disposition.',
      pt: 'Abra um arquivo ou prévia em uma janela larga para ver o painel direito no layout escolhido.',
      ru: 'Откройте файл или предпросмотр в широком окне, чтобы увидеть выбранную ширину правой панели.',
    },
    when: {
      en: 'Visible when opening the right panel', zh: '打开右栏时可见', ja: '右パネルを開いたときに表示',
      de: 'Sichtbar beim Öffnen des rechten Panels', es: 'Visible al abrir el panel derecho',
      fr: 'Visible à l’ouverture du panneau droit', pt: 'Visível ao abrir o painel direito', ru: 'Видно при открытии правой панели',
    },
  },
  '@miorin/dsh-sideby-note#enabled': {
    text: {
      en: 'Open Sideby Note from the left panel bar or press Mod+E in a conversation.',
      zh: '从左侧全局面板栏打开「边记部」，或在对话中按 Mod+E 呼出浮窗。',
      ja: '左のパネルバーから Sideby Note を開くか、会話中に Mod+E を押します。',
      de: 'Öffnen Sie Sideby Note in der linken Leiste oder drücken Sie Mod+E im Chat.',
      es: 'Abra Sideby Note desde la barra izquierda o pulse Mod+E en la conversación.',
      fr: 'Ouvrez Sideby Note depuis la barre gauche ou appuyez sur Mod+E dans la discussion.',
      pt: 'Abra o Sideby Note na barra esquerda ou pressione Mod+E na conversa.',
      ru: 'Откройте Sideby Note на левой панели или нажмите Mod+E в диалоге.',
    },
  },
  '@miorin/dsh-iceberg#enabled': {
    anchor: 'right-panel',
    text: {
      en: 'Open Tip of the iceberg in the right panel or via the shortcut icon in Files.',
      zh: '在右侧栏打开「冰山一角」，或从「文件」页顶栏快捷按钮进入。',
      ja: '右パネルまたは「ファイル」上部のボタンから「氷山の一角」を開きます。',
      de: 'Öffnen Sie „Spitze des Eisbergs“ im rechten Panel oder über die Datei-Ansicht.',
      es: 'Abra «La punta del iceberg» en el panel derecho o desde Archivos.',
      fr: 'Ouvrez « La partie émergée » dans le panneau droit ou depuis Fichiers.',
      pt: 'Abra «Ponta do iceberg» no painel direito ou pela aba Arquivos.',
      ru: 'Откройте «Верхушка айсберга» на правой панели или из вкладки «Файлы».',
    },
  },
  '@miorin/dsh-mermaid-render#chat': {
    text: {
      en: 'Mermaid code blocks in replies now render as interactive diagrams.',
      zh: '回复中的 Mermaid 代码块会直接渲染为交互式图表。',
      ja: '返信内の Mermaid コードブロックが対話型の図として表示されます。',
      de: 'Mermaid-Codeblöcke in Antworten werden als interaktive Diagramme dargestellt.',
      es: 'Los bloques Mermaid de las respuestas se muestran como diagramas interactivos.',
      fr: 'Les blocs Mermaid des réponses s’affichent en diagrammes interactifs.',
      pt: 'Blocos Mermaid nas respostas passam a aparecer como diagramas interativos.',
      ru: 'Блоки Mermaid в ответах отображаются как интерактивные диаграммы.',
    },
  },
  '@miorin/dsh-resonance#enabled': {
    text: {
      en: 'Pick the Resonance preset for a new session, then switch to its canvas tab.',
      zh: '新建会话时选择「共鸣模式」预设，发出消息后切到「共鸣」画布页签。',
      ja: '新しいセッションで共鳴プリセットを選び、キャンバスタブに切り替えます。',
      de: 'Wählen Sie bei einer neuen Sitzung die Resonanz-Voreinstellung und öffnen Sie die Leinwand.',
      es: 'Elija el ajuste Resonancia en una sesión nueva y pase a la pestaña del lienzo.',
      fr: 'Choisissez le préréglage Résonance dans une nouvelle session, puis ouvrez le canevas.',
      pt: 'Escolha a predefinição Ressonância em uma nova sessão e abra a aba do canvas.',
      ru: 'Выберите предустановку «Резонанс» для нового сеанса и откройте вкладку холста.',
    },
  },
  '@miorin/dsh-message-translate#enabled': {
    text: {
      en: 'Click the translate icon below any finished message to show a translation in place.',
      zh: '点击任意已完成消息下方的翻译图标，即可就地显示译文。',
      ja: '完了したメッセージの下の翻訳アイコンを押すと、その場に訳文を表示します。',
      de: 'Klicken Sie unter einer fertigen Nachricht auf das Übersetzen-Symbol.',
      es: 'Pulse el icono de traducción bajo cualquier mensaje terminado para traducirlo.',
      fr: 'Cliquez sur l’icône de traduction sous un message terminé pour afficher la traduction.',
      pt: 'Clique no ícone de tradução abaixo de qualquer mensagem concluída.',
      ru: 'Нажмите значок перевода под завершённым сообщением, чтобы увидеть перевод.',
    },
  },
  '@miorin/dsh-acp-agents#enabled': {
    text: {
      en: 'Start an external agent session from the New session screen, or open details to configure profiles.',
      zh: '在「新会话」中发起外部智能体对话，或在插件详情中配置智能体与 MCP。',
      ja: '新規セッションから外部エージェント会話を始めるか、詳細で設定します。',
      de: 'Starten Sie eine externe Agentensitzung oder konfigurieren Sie Profile in den Details.',
      es: 'Inicie una sesión de agente externo o configure los perfiles en los detalles.',
      fr: 'Démarrez une session d’agent externe ou configurez les profils dans les détails.',
      pt: 'Inicie uma sessão de agente externo ou configure os perfis nos detalhes.',
      ru: 'Начните сеанс внешнего агента или настройте профили в сведениях о плагине.',
    },
  },
}

export function fallbackLandmarkOf(itemId: string, locale: string): ParsedLandmark | undefined {
  const spec = BUNDLED_LANDMARKS[itemId]
  if (!spec) return undefined
  return {
    text: pickText(spec.text, locale),
    ...(spec.anchor ? { anchor: spec.anchor } : {}),
    ...(spec.when ? { when: pickText(spec.when, locale) } : {}),
  }
}
