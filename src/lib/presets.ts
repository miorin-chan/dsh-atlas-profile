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
  projects: ['@miorin/dsh-workspace-switcher', '@miorin/dsh-watched-sessions', '@miorin/dsh-workspace-default-preset'],
  'sidebar-inbox': ['@miorin/dsh-whale-post', '@miorin/dsh-session-sounds', '@miorin/dsh-session-unread'],
  background: ['@miorin/dsh-session-sounds', '@miorin/dsh-whale-post', '@miorin/dsh-session-unread'],
  archive: ['@miorin/dsh-session-distill', '@miorin/dsh-session-rewind', '@miorin/dsh-session-caesura'],
  focus: ['@miorin/dsh-session-draft', '@miorin/dsh-watched-sessions', '@miorin/dsh-auto-pin-session'],
  mobile: ['@miorin/dsh-mobile-composer-collapse', '@miorin/dsh-mobile-composer-focus'],
}
const INBOX_TITLE: LocalizedText = {"en":"Handle pending tasks in the sidebar","zh":"在侧栏集中处理待办","ja":"サイドバーで未処理のタスクにまとめて対応","de":"Offene Aufgaben in der Seitenleiste bearbeiten","es":"Gestionar las tareas pendientes desde la barra lateral","fr":"Traiter les tâches en attente dans le volet gauche","pt":"Resolver pendências na barra lateral","ru":"Работать со всеми текущими задачами на боковой панели"}
const INBOX_DESC: LocalizedText = {"en":"Review pending approvals, unanswered questions and background jobs together in Activity hub.","zh":"在侧栏中控台集中处理待审批、待答复和后台任务。","ja":"承認待ち・回答待ち・バックグラウンドタスクをアクティビティハブにまとめます。","de":"Freigaben, offene Fragen und Hintergrundaufgaben gesammelt in der Aktivitätszentrale anzeigen.","es":"Reúna aprobaciones, preguntas pendientes y tareas en segundo plano en el Centro de actividad.","fr":"Regroupez approbations, questions en attente et tâches en arrière-plan dans le Centre d’activité.","pt":"Reúna aprovações, perguntas pendentes e tarefas em segundo plano na Central de atividades.","ru":"Соберите запросы на одобрение, открытые вопросы и фоновые задачи в Центре активности."}
const PRESETS: readonly { id: string; title: LocalizedText; description: LocalizedText; members: string[] }[] = [{"id":"projects","title":{"en":"Switch between projects","zh":"在多个项目间切换","ja":"複数のプロジェクトを行き来する","de":"Zwischen Projekten wechseln","es":"Cambiar de proyecto","fr":"Passer d’un projet à l’autre","pt":"Alternar entre projetos","ru":"Переключаться между проектами"},"description":{"en":"Identify workspaces by title badges and subtitles in the flat list. Switch session list views anytime.","zh":"在标题和列表中辨认工作区，按需切换列表视图。","ja":"タイトル横のバッジと単一リストのサブタイトルでワークスペースを見分け、セッション一覧の表示を切り替えられます。","de":"Arbeitsbereiche an der Beschriftung neben dem Titel und am Untertitel in der gemeinsamen Liste erkennen. Die Listenansicht lässt sich jederzeit wechseln.","es":"Identifique cada espacio de trabajo por la etiqueta junto al título y el subtítulo en la lista sin agrupar. Cambie de vista cuando quiera.","fr":"Repérez chaque espace de travail grâce au badge près du titre et au sous-titre dans la liste unique. Changez de vue à tout moment.","pt":"Identifique o espaço de trabalho pela etiqueta ao lado do título e pelo subtítulo na lista sem agrupamento. Alterne entre as visualizações da lista de sessões.","ru":"Узнавайте рабочую область по метке рядом с заголовком и подзаголовку в едином списке. Меняйте вид списка сеансов в любой момент."},"members":["@miorin/dsh-workspace-title-badge#enabled","@miorin/dsh-session-workspace-label#enabled","@miorin/dsh-session-list-toggle#enabled"]},{"id":"sidebar-inbox","title":{"en":"Handle pending tasks in the sidebar","zh":"在侧栏集中处理待办","ja":"サイドバーで未処理のタスクにまとめて対応","de":"Offene Aufgaben in der Seitenleiste bearbeiten","es":"Gestionar las tareas pendientes desde la barra lateral","fr":"Traiter les tâches en attente dans le volet gauche","pt":"Resolver pendências na barra lateral","ru":"Работать со всеми текущими задачами на боковой панели"},"description":{"en":"Review pending approvals, unanswered questions and background jobs together in Activity hub.","zh":"在侧栏中控台集中处理待审批、待答复和后台任务。","ja":"承認待ち・回答待ち・バックグラウンドタスクをアクティビティハブにまとめます。","de":"Freigaben, offene Fragen und Hintergrundaufgaben gesammelt in der Aktivitätszentrale anzeigen.","es":"Reúna aprobaciones, preguntas pendientes y tareas en segundo plano en el Centro de actividad.","fr":"Regroupez approbations, questions en attente et tâches en arrière-plan dans le Centre d’activité.","pt":"Reúna aprovações, perguntas pendentes e tarefas em segundo plano na Central de atividades.","ru":"Соберите запросы на одобрение, открытые вопросы и фоновые задачи в Центре активности."},"members":["@miorin/dsh-approval-inbox#inbox","@miorin/dsh-question-inbox#inbox","@miorin/dsh-background-jobs-sidebar#inbox"]},{"id":"background","title":{"en":"Work in the background","zh":"让助手在后台工作","ja":"バックグラウンドで作業を任せる","de":"Assistenten im Hintergrund arbeiten lassen","es":"Dejar que el asistente trabaje en segundo plano","fr":"Laisser l’assistant travailler en arrière-plan","pt":"Deixar o assistente trabalhar em segundo plano","ru":"Дать помощнику работать в фоне"},"description":{"en":"Check background jobs in the sidebar’s Activity hub and see how many sessions need attention.","zh":"在侧栏中控台查看后台任务，跟进待处理的会话。","ja":"サイドバーのアクティビティハブでバックグラウンドタスクを確認し、対応待ちのセッション数を把握できます。","de":"Hintergrundaufgaben in der Aktivitätszentrale der Seitenleiste prüfen und sehen, wie viele Sitzungen auf Sie warten.","es":"Consulte las tareas en segundo plano en el Centro de actividad de la barra lateral y compruebe cuántas sesiones están pendientes.","fr":"Consultez les tâches en arrière-plan dans le Centre d’activité du volet gauche et voyez combien de sessions vous attendent.","pt":"Veja as tarefas em segundo plano na Central de atividades da barra lateral e confira quantas sessões estão pendentes.","ru":"Следите за фоновыми задачами в Центре активности на боковой панели и проверяйте, сколько сеансов ждут вашего ответа."},"members":["@miorin/dsh-background-jobs-sidebar#inbox","@miorin/dsh-activity-hub#surface","@miorin/dsh-collapsed-sidebar-status#enabled"]},{"id":"archive","title":{"en":"After a session is archived","zh":"当会话归档之后","ja":"セッションをアーカイブしたあと","de":"Nach dem Archivieren einer Sitzung","es":"Tras archivar una sesión","fr":"Une fois une session archivée","pt":"Depois de arquivar uma sessão","ru":"После архивации сеанса"},"description":{"en":"Start a new conversation in the same workspace, and read archived sessions anytime without restoring them.","zh":"留在原工作区开启新对话，随时翻阅旧记录，无需取消归档。","ja":"同じワークスペースで新しい会話を始め、アーカイブしたセッションも解除せずにそのまま読めます。","de":"Im selben Arbeitsbereich eine neue Unterhaltung beginnen und archivierte Sitzungen jederzeit lesen, ohne sie wiederherzustellen.","es":"Empiece una nueva conversación en el mismo espacio de trabajo y consulte las sesiones archivadas en cualquier momento sin restaurarlas.","fr":"Ouvrez une nouvelle conversation dans le même espace de travail et relisez les sessions archivées à tout moment sans les restaurer.","pt":"Abra uma nova conversa no mesmo espaço de trabalho e leia sessões arquivadas a qualquer momento sem restaurá-las.","ru":"Начинайте новую беседу в той же рабочей области и в любой момент перечитывайте архивные сеансы, не восстанавливая их."},"members":["@miorin/dsh-workspace-after-archive#enabled","@miorin/dsh-archived-session-viewer#enabled"]},{"id":"focus","title":{"en":"Find sessions quickly","zh":"快速找回会话","ja":"セッションをすばやく見つける","de":"Sitzungen schnell wiederfinden","es":"Encontrar sesiones rápidamente","fr":"Retrouver rapidement une session","pt":"Encontrar sessões rapidamente","ru":"Быстро находить сеансы"},"description":{"en":"Find sessions by previous titles with quick search. Check session counts by status.","zh":"用过去的标题搜索会话，并查看各状态的会话数量。","ja":"クイック検索で以前のタイトルからセッションを探し、状態別の件数を確認できます。","de":"Mit der Schnellsuche Sitzungen über frühere Titel finden und die Anzahl je Status prüfen.","es":"Use la búsqueda rápida para encontrar sesiones por títulos anteriores y consulte cuántas hay en cada estado.","fr":"Retrouvez vos sessions par leurs anciens titres avec la recherche rapide et consultez le nombre de sessions par état.","pt":"Use a busca rápida para encontrar sessões por títulos anteriores e confira quantas há em cada status.","ru":"Находите сеансы по прежним заголовкам через быстрый поиск и проверяйте число сеансов в каждом состоянии."},"members":["@miorin/dsh-workspace-switcher#enabled","@miorin/dsh-session-title-history#enabled","@miorin/dsh-collapsed-sidebar-status#enabled"]},{"id":"mobile","title":{"en":"Use DSH on a phone","zh":"在手机上使用","ja":"スマートフォンで使う","de":"Auf dem Smartphone nutzen","es":"Usar DSH en el móvil","fr":"Utiliser DSH sur téléphone","pt":"Usar o DSH no celular","ru":"Работать с телефона"},"description":{"en":"Full-width sidebar, swipe back, and room below the iOS status bar. Wide windows stay as they are.","zh":"侧栏铺满屏幕，从左边缘滑动返回，避开 iOS 顶部模糊带。宽屏窗口不受影响。","ja":"サイドバーを全幅で表示し、左端からのスワイプで戻り、iOSの上部のぼかしを避けます。幅の広いウィンドウは変わりません。","de":"Seitenleiste in voller Breite, Zurückwischen und Abstand zur iOS-Statusleiste. Breite Fenster bleiben unverändert.","es":"Barra lateral a todo el ancho, deslizar para volver y margen bajo la barra de estado de iOS. Las ventanas anchas no cambian.","fr":"Volet pleine largeur, balayage pour revenir et marge sous la barre d’état d’iOS. Les fenêtres larges ne changent pas.","pt":"Barra lateral em largura total, deslizar para voltar e espaço abaixo da barra de status do iOS. Janelas largas não mudam.","ru":"Боковая панель во всю ширину, возврат смахиванием и отступ под строкой состояния iOS. Широкие окна не меняются."},"members":["@miorin/dsh-mobile-full-sidebar#enabled","@miorin/dsh-swipe-back#enabled","@miorin/dsh-ios-top-clearance#enabled"]}]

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
