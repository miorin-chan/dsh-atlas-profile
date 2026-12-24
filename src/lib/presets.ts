/** Compact bundled default groups, collections, fixed presets and compile-time catalog fallbacks. */
import {
  ACTIVITY_HUB_INBOX, PROFILE_OWNER, parseDeclaration, pickText,
  type CollectionSpec, type GroupSpec, type LocalizedText, type ParsedSettingItem,
} from './contract.js'
import type { Platform } from './platform.js'
import { PURPOSE_GROUPS, canonicalGroup, fallbackLandmarkOf, fallbackSurfacesOf } from './surfaces.js'
import { CATALOG_PACKAGES } from './catalog-data.js'

export interface PresetSpec { id: string; title: string; description: string; members: string[]; related?: string[] }
export interface PackageInstallInfo { owner: string; version: string; dsh?: string; title: string; description: string }

interface FallbackPkg {
  owner: string; version: string; dsh?: string; group: string
  title: LocalizedText; description: LocalizedText; declaration: () => unknown
}

const FALLBACKS: readonly FallbackPkg[] = CATALOG_PACKAGES.map(p => ({
  owner: p.owner, version: p.version, ...(p.dsh ? { dsh: p.dsh } : {}), group: p.group,
  title: p.title, description: p.description, declaration: () => p.settings,
}))

export const BUNDLED_PACKAGE_FALLBACKS: Readonly<Record<string, FallbackPkg>> = Object.fromEntries(FALLBACKS.map(p => [p.owner, p]))
const TWEAK_OWNERS = new Set(CATALOG_PACKAGES.filter(p => p.tweak).map(p => p.owner))
export const isTweakOwner = (owner: string): boolean => TWEAK_OWNERS.has(owner)
const PRESET_RELATED: Readonly<Record<string, readonly string[]>> = {
  projects: ['@miorin/dsh-watched-sessions', '@miorin/dsh-workspace-default-preset'],
  'sidebar-inbox': ['@miorin/dsh-whale-post', '@miorin/dsh-session-sounds', '@miorin/dsh-session-unread'],
  background: ['@miorin/dsh-session-sounds', '@miorin/dsh-whale-post', '@miorin/dsh-session-unread'],
  archive: ['@miorin/dsh-session-distill', '@miorin/dsh-session-rewind', '@miorin/dsh-session-caesura'],
  focus: ['@miorin/dsh-session-draft', '@miorin/dsh-watched-sessions', '@miorin/dsh-auto-pin-session'],
  mobile: ['@miorin/dsh-mobile-composer-collapse', '@miorin/dsh-mobile-composer-focus'],
}
/** The open collection behind Activity hub and the fixed preset built on it share their wording. */
const INBOX_TITLE: LocalizedText = {"en":"Look after every session from the sidebar","zh":"在侧栏照看所有会话","ja":"サイドバーですべてのセッションに目を配る","de":"Alle Sitzungen von der Seitenleiste aus betreuen","es":"Atender todas las sesiones desde la barra lateral","fr":"Suivre toutes les sessions depuis le volet gauche","pt":"Acompanhar todas as sessões pela barra lateral","ru":"Следить за всеми сеансами с боковой панели"}
const INBOX_DESC: LocalizedText = {"en":"Answer approvals and questions from any session in place, with background jobs listed alongside.","zh":"其他会话的审批和提问在侧栏底部就地处理，后台任务也列在那里。","ja":"どのセッションの承認や質問にもその場で対応でき、バックグラウンドタスクも同じ場所に並びます。","de":"Freigaben und Rückfragen aller Sitzungen direkt beantworten. Hintergrundaufgaben stehen gleich daneben.","es":"Responda allí mismo a las aprobaciones y preguntas de cualquier sesión, junto a las tareas en segundo plano.","fr":"Répondez sur place aux approbations et aux questions de chaque session, à côté des tâches en arrière-plan.","pt":"Responda ali mesmo a aprovações e perguntas de qualquer sessão, ao lado das tarefas em segundo plano.","ru":"Отвечайте на запросы и вопросы любого сеанса на месте. Фоновые задачи показаны там же."}
const PRESETS: readonly { id: string; title: LocalizedText; description: LocalizedText; members: string[] }[] = [
  {"id":"projects","title":{"en":"Switch between projects","zh":"在多个项目间切换","ja":"複数のプロジェクトを行き来する","de":"Zwischen Projekten wechseln","es":"Cambiar de proyecto","fr":"Passer d’un projet à l’autre","pt":"Alternar entre projetos","ru":"Переключаться между проектами"},"description":{"en":"Switch workspaces with a shortcut, and tell them apart even when the sidebar shows one list.","zh":"用快捷键切换工作区，侧栏选「单列表」时也看得出会话属于哪个。","ja":"ショートカットでワークスペースを切り替え、1 つのリストにまとめても見分けられます。","de":"Arbeitsbereiche per Tastenkürzel wechseln und auch in einer einzigen Liste unterscheiden.","es":"Cambie de espacio de trabajo con un atajo y distíngalos aunque la barra muestre una sola lista.","fr":"Changez d’espace de travail par raccourci et distinguez-les même dans une seule liste.","pt":"Troque de espaço de trabalho por atalho e distinga-os mesmo em uma única lista.","ru":"Переключайте рабочие области сочетанием клавиш и различайте их даже в едином списке."},"members":["@miorin/dsh-workspace-switcher#enabled","@miorin/dsh-workspace-title-badge#enabled","@miorin/dsh-session-workspace-label#enabled"]},
  {"id":"sidebar-inbox","title":INBOX_TITLE,"description":INBOX_DESC,"members":["@miorin/dsh-approval-inbox#inbox","@miorin/dsh-question-inbox#inbox","@miorin/dsh-background-jobs-sidebar#inbox"]},
  {"id":"background","title":{"en":"Work in the background","zh":"让助手在后台工作","ja":"バックグラウンドで作業を任せる","de":"Assistenten im Hintergrund arbeiten lassen","es":"Dejar que el asistente trabaje en segundo plano","fr":"Laisser l’assistant travailler en arrière-plan","pt":"Deixar o assistente trabalhar em segundo plano","ru":"Дать помощнику работать в фоне"},"description":{"en":"Check background jobs in Activity hub, keep only sessions needing attention in the list, and see counts while the sidebar is collapsed.","zh":"在侧栏中控台查看后台任务，会话列表可以只留需关注的，收起侧栏也能看到数量。","ja":"アクティビティハブでバックグラウンドタスクを確認し、一覧を要確認のセッションだけに絞れます。サイドバーを折りたたんでも件数が見えます。","de":"Hintergrundaufgaben in der Aktivitätszentrale prüfen, die Liste auf Sitzungen mit Handlungsbedarf beschränken und die Anzahl auch bei eingeklappter Seitenleiste sehen.","es":"Consulte las tareas en segundo plano en el Centro de actividad, deje en la lista solo las sesiones que requieren atención y vea cuántas hay con la barra lateral contraída.","fr":"Consultez les tâches en arrière-plan dans le Centre d’activité, ne gardez dans la liste que les sessions à suivre et voyez leur nombre même volet replié.","pt":"Veja as tarefas em segundo plano na Central de atividades, deixe na lista só as sessões que exigem atenção e confira quantas há com a barra lateral recolhida.","ru":"Следите за фоновыми задачами в Центре активности, оставляйте в списке только требующие внимания сеансы и видьте их число при свёрнутой панели."},"members":["@miorin/dsh-background-jobs-sidebar#inbox","@miorin/dsh-activity-hub#surface","@miorin/dsh-collapsed-sidebar-status#enabled","@miorin/dsh-session-list-toggle#enabled"]},
  {"id":"archive","title":{"en":"After a session is archived","zh":"当会话归档之后","ja":"セッションをアーカイブしたあと","de":"Nach dem Archivieren einer Sitzung","es":"Tras archivar una sesión","fr":"Une fois une session archivée","pt":"Depois de arquivar uma sessão","ru":"После архивации сеанса"},"description":{"en":"Start a new conversation in the same workspace, and read archived sessions anytime without restoring them.","zh":"留在原工作区开启新对话，随时翻阅旧记录，无需取消归档。","ja":"同じワークスペースで新しい会話を始め、アーカイブしたセッションも解除せずにそのまま読めます。","de":"Im selben Arbeitsbereich eine neue Unterhaltung beginnen und archivierte Sitzungen jederzeit lesen, ohne sie wiederherzustellen.","es":"Empiece una nueva conversación en el mismo espacio de trabajo y consulte las sesiones archivadas en cualquier momento sin restaurarlas.","fr":"Ouvrez une nouvelle conversation dans le même espace de travail et relisez les sessions archivées à tout moment sans les restaurer.","pt":"Abra uma nova conversa no mesmo espaço de trabalho e leia sessões arquivadas a qualquer momento sem restaurá-las.","ru":"Начинайте новую беседу в той же рабочей области и в любой момент перечитывайте архивные сеансы, не восстанавливая их."},"members":["@miorin/dsh-workspace-after-archive#enabled","@miorin/dsh-archived-session-viewer#enabled"]},
  {"id":"focus","title":{"en":"Find sessions quickly","zh":"快速找回会话","ja":"セッションをすばやく見つける","de":"Sitzungen schnell wiederfinden","es":"Encontrar sesiones rápidamente","fr":"Retrouver rapidement une session","pt":"Encontrar sessões rapidamente","ru":"Быстро находить сеансы"},"description":{"en":"Search with a shortcut, by past titles too, and read archived sessions without restoring them.","zh":"按快捷键搜会话，旧标题也能搜到，归档的会话可以直接翻看。","ja":"ショートカットで検索でき、以前のタイトルでも見つかります。アーカイブしたセッションもそのまま読めます。","de":"Per Tastenkürzel suchen, auch nach früheren Titeln, und archivierte Sitzungen direkt lesen.","es":"Busque con un atajo, también por títulos anteriores, y lea las sesiones archivadas sin restaurarlas.","fr":"Cherchez par raccourci, même par ancien titre, et lisez les sessions archivées sans les restaurer.","pt":"Busque por atalho, inclusive por títulos anteriores, e leia sessões arquivadas sem restaurá-las.","ru":"Ищите сочетанием клавиш, в том числе по прежним заголовкам, и читайте архивные сеансы, не восстанавливая их."},"members":["@miorin/dsh-workspace-switcher#enabled","@miorin/dsh-session-title-history#enabled","@miorin/dsh-archived-session-viewer#enabled"]},
  {"id":"mobile","title":{"en":"Use DSH on a phone","zh":"在手机上使用","ja":"スマートフォンで使う","de":"Auf dem Smartphone nutzen","es":"Usar DSH en el móvil","fr":"Utiliser DSH sur téléphone","pt":"Usar o DSH no celular","ru":"Работать с телефона"},"description":{"en":"Full-width sidebar, swipe back, and room below the iOS status bar. Wide windows stay as they are.","zh":"侧栏铺满屏幕，从左边缘滑动返回，避开 iOS 顶部模糊带。宽屏窗口不受影响。","ja":"サイドバーを全幅で表示し、左端からのスワイプで戻り、iOSの上部のぼかしを避けます。幅の広いウィンドウは変わりません。","de":"Seitenleiste in voller Breite, Zurückwischen und Abstand zur iOS-Statusleiste. Breite Fenster bleiben unverändert.","es":"Barra lateral a todo el ancho, deslizar para volver y margen bajo la barra de estado de iOS. Las ventanas anchas no cambian.","fr":"Volet pleine largeur, balayage pour revenir et marge sous la barre d’état d’iOS. Les fenêtres larges ne changent pas.","pt":"Barra lateral em largura total, deslizar para voltar e espaço abaixo da barra de status do iOS. Janelas largas não mudam.","ru":"Боковая панель во всю ширину, возврат смахиванием и отступ под строкой состояния iOS. Широкие окна не меняются."},"members":["@miorin/dsh-mobile-full-sidebar#enabled","@miorin/dsh-swipe-back#enabled","@miorin/dsh-ios-top-clearance#enabled"]},
]

export const standardGroups = (locale: string): GroupSpec[] =>
  PURPOSE_GROUPS.map(g => ({ id: `${PROFILE_OWNER}#${g.id}`, owner: PROFILE_OWNER, title: pickText(g.title, locale), order: g.order }))

export const builtinCollections = (locale: string): CollectionSpec[] => [{
  id: ACTIVITY_HUB_INBOX, owner: '@miorin/dsh-activity-hub',
  title: pickText(INBOX_TITLE, locale), description: pickText(INBOX_DESC, locale), group: '@miorin/dsh-atlas-profile#activity',
}]

export const bundledPresets = (locale: string): PresetSpec[] =>
  PRESETS.map(p => ({
    id: p.id, title: pickText(p.title, locale), description: pickText(p.description, locale),
    members: [...p.members], ...(PRESET_RELATED[p.id] ? { related: [...PRESET_RELATED[p.id]] } : {}),
  }))

let bundledPlatforms: ReadonlyMap<string, Platform> | undefined
/** The platform a bundled setting declares. Installed versions that predate the field fall back to it. */
export function fallbackPlatformOf(itemId: string): Platform | undefined {
  bundledPlatforms ??= new Map(FALLBACKS.flatMap(p => parseDeclaration(p.declaration(), p.owner, 'en', { strict: true }).items
    .flatMap(item => item.platform ? [[item.id, item.platform] as const] : [])))
  return bundledPlatforms.get(itemId)
}

export function bundledInstallInfo(locale: string): Record<string, PackageInstallInfo> {
  return Object.fromEntries(FALLBACKS.map(p => [p.owner, {
    owner: p.owner, version: p.version, ...(p.dsh ? { dsh: p.dsh } : {}),
    title: pickText(p.title, locale), description: pickText(p.description, locale),
  }]))
}

export const fallbackGroupOf = (owner: string): string | undefined => canonicalGroup(BUNDLED_PACKAGE_FALLBACKS[owner]?.group, owner)

export function bundledFallbackItems(owner: string, locale: string): ParsedSettingItem[] {
  const entry = BUNDLED_PACKAGE_FALLBACKS[owner]
  if (!entry) return []
  const description = pickText(entry.description, locale)
  return parseDeclaration(entry.declaration(), owner, locale, { strict: true }).items.map((item, idx) => {
    const landmark = item.landmark ?? fallbackLandmarkOf(item.id, locale)
    return {
      ...item,
      description: item.description ?? (idx === 0 ? description : undefined),
      group: canonicalGroup(item.group ?? entry.group, owner),
      surface: item.surface ?? fallbackSurfacesOf(owner),
      ...(landmark ? { landmark } : {}),
    }
  })
}
