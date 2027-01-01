/** Compact bundled default groups, collections, fixed presets and compile-time catalog fallbacks. */
import {
  ACTIVITY_HUB_INBOX, PROFILE_OWNER, isPlainObject, parseDeclaration, parseFlags, pickText,
  type Caution, type CollectionSpec, type GroupSpec, type LocalizedText, type ParsedSettingItem,
} from './contract.js'
import { PURPOSE_GROUPS, canonicalGroup, fallbackLandmarkOf, fallbackSurfacesOf } from './surfaces.js'
import { CATALOG_PACKAGES } from './catalog-data.js'

export interface PresetSpec { id: string; title: string; description: string; members: string[]; related?: string[] }
export interface PackageInstallInfo { owner: string; title: string; description: string }

interface FallbackPkg {
  owner: string; group: string
  title: LocalizedText; description: LocalizedText; declaration: () => unknown
}

const FALLBACKS: readonly FallbackPkg[] = CATALOG_PACKAGES.map(p => ({
  owner: p.owner, group: p.group,
  title: p.title, description: p.description, declaration: () => p.settings,
}))

export const BUNDLED_PACKAGE_FALLBACKS: Readonly<Record<string, FallbackPkg>> = Object.fromEntries(FALLBACKS.map(p => [p.owner, p]))
const TWEAK_OWNERS = new Set(CATALOG_PACKAGES.filter(p => p.tweak).map(p => p.owner))
export const isTweakOwner = (owner: string): boolean => TWEAK_OWNERS.has(owner)
const STANDALONE_OWNERS = new Set(CATALOG_PACKAGES.filter(p => p.standalone).map(p => p.owner))
export const isStandaloneOwner = (owner: string): boolean => STANDALONE_OWNERS.has(owner)
const PRESET_RELATED: Readonly<Record<string, readonly string[]>> = {
  projects: ['@miorin/dsh-workspace-default-preset'],
  'sidebar-inbox': ['@miorin/dsh-whale-post', '@miorin/dsh-session-sounds', '@miorin/dsh-session-unread'],
  background: ['@miorin/dsh-whale-post', '@miorin/dsh-session-unread'],
  focus: ['@miorin/dsh-session-draft'],
  changes: ['@miorin/dsh-iceberg', '@miorin/dsh-mermaid-render', '@miorin/dsh-aggressive-sidebar'],
  continue: ['@miorin/dsh-next-actions', '@miorin/dsh-session-caesura'],
  'session-list': ['@miorin/dsh-session-workspace-label', '@miorin/dsh-collapsed-sidebar-status', '@miorin/dsh-session-title-history'],
  models: ['@miorin/dsh-peak-clock'],
  reading: ['@miorin/dsh-repo-atelier', '@miorin/dsh-preview-file-navigation', '@miorin/dsh-aggressive-sidebar'],
  notes: ['@miorin/dsh-quick-phrases', '@miorin/dsh-session-mention'],
  voice: ['@miorin/dsh-desktop-input', '@miorin/dsh-quick-phrases'],
}
/** The open collection behind Activity hub and the fixed preset built on it share their wording. */
const INBOX_TITLE: LocalizedText = {"en":"Handle approvals and questions","zh":"处理审批与提问","ja":"承認と質問に対応する","de":"Freigaben und Rückfragen erledigen","es":"Atender aprobaciones y preguntas","fr":"Traiter approbations et questions","pt":"Tratar aprovações e perguntas","ru":"Ответы на запросы и вопросы"}
const INBOX_DESC: LocalizedText = {"en":"Respond to any session without switching to it. Background jobs are listed alongside.","zh":"不用切换会话，就能答复其他会话的审批和提问，后台任务也列在一起。","ja":"セッションを切り替えずに、ほかのセッションの承認や質問に対応できます。バックグラウンドタスクも同じ場所に並びます。","de":"Auf jede Sitzung reagieren, ohne zu ihr zu wechseln. Hintergrundaufgaben stehen gleich daneben.","es":"Responda a cualquier sesión sin cambiar a ella. Las tareas en segundo plano aparecen al lado.","fr":"Répondez à n’importe quelle session sans y basculer. Les tâches en arrière-plan figurent à côté.","pt":"Responda a qualquer sessão sem mudar para ela. As tarefas em segundo plano aparecem ao lado.","ru":"Отвечайте любому сеансу, не переключаясь на него. Фоновые задачи показаны рядом."}
const PRESETS: readonly { id: string; title: LocalizedText; description: LocalizedText; members: string[] }[] = [
  {"id":"projects","title":{"en":"Switch projects","zh":"切换项目","ja":"プロジェクトを切り替える","de":"Projekte wechseln","es":"Cambiar de proyecto","fr":"Changer de projet","pt":"Trocar de projeto","ru":"Смена проекта"},"description":{"en":"Switch workspaces with a shortcut, and tell them apart even when the sidebar shows one list.","zh":"用快捷键切换工作区，侧栏选「单列表」时也看得出会话属于哪个。","ja":"ショートカットでワークスペースを切り替え、1 つのリストにまとめても見分けられます。","de":"Arbeitsbereiche per Tastenkürzel wechseln und auch in einer einzigen Liste unterscheiden.","es":"Cambie de espacio de trabajo con un atajo y distíngalos aunque la barra muestre una sola lista.","fr":"Changez d’espace de travail par raccourci et distinguez-les même dans une seule liste.","pt":"Troque de espaço de trabalho por atalho e distinga-os mesmo em uma única lista.","ru":"Переключайте рабочие области сочетанием клавиш и различайте их даже в едином списке."},"members":["@miorin/dsh-workspace-switcher#enabled","@miorin/dsh-workspace-title-badge#enabled","@miorin/dsh-session-workspace-label#enabled"]},
  {"id":"sidebar-inbox","title":INBOX_TITLE,"description":INBOX_DESC,"members":["@miorin/dsh-activity-hub#approval","@miorin/dsh-activity-hub#question","@miorin/dsh-activity-hub#background-jobs"]},
  {"id":"background","title":{"en":"Work in the background","zh":"让助手在后台工作","ja":"バックグラウンドで作業を任せる","de":"Assistenten im Hintergrund arbeiten lassen","es":"Dejar que el asistente trabaje en segundo plano","fr":"Laisser l’assistant travailler en arrière-plan","pt":"Deixar o assistente trabalhar em segundo plano","ru":"Дать помощнику работать в фоне"},"description":{"en":"Hear a sound when a reply is done or needs you, see background jobs in the sidebar, and keep session counts in view while it is collapsed.","zh":"回复完成或等你处理时响一声，后台任务列在侧栏，收起侧栏也能看到会话数量。","ja":"返信が終わったときや対応が必要なときに音で知らせます。バックグラウンドタスクはサイドバーに並び、折りたたんでも件数が見えます。","de":"Ein Ton meldet fertige Antworten und Rückfragen, Hintergrundaufgaben stehen in der Seitenleiste, und eingeklappt bleibt die Anzahl der Sitzungen sichtbar.","es":"Un sonido avisa cuando una respuesta termina o le necesita, las tareas en segundo plano aparecen en la barra lateral y, al contraerla, sigue viendo cuántas sesiones hay.","fr":"Un son signale une réponse terminée ou une demande, les tâches en arrière-plan figurent dans le volet gauche et, une fois replié, le nombre de sessions reste visible.","pt":"Um som avisa quando uma resposta termina ou precisa de você, as tarefas em segundo plano ficam na barra lateral e, recolhida, ela ainda mostra quantas sessões há.","ru":"Звук сообщает, что ответ готов или нужен ваш ответ, фоновые задачи видны на боковой панели, а в свёрнутом виде остаётся число сеансов."},"members":["@miorin/dsh-activity-hub#background-jobs","@miorin/dsh-activity-hub#surface","@miorin/dsh-collapsed-sidebar-status#enabled","@miorin/dsh-session-sounds#enabled"]},
  {"id":"focus","title":{"en":"Find sessions","zh":"找回会话","ja":"セッションを見つける","de":"Sitzungen wiederfinden","es":"Encontrar sesiones","fr":"Retrouver une session","pt":"Encontrar sessões","ru":"Поиск сеансов"},"description":{"en":"Search with a shortcut, by past titles too, and read archived sessions without restoring them.","zh":"按快捷键搜会话，旧标题也能搜到，归档的会话可以直接翻看。","ja":"ショートカットで検索でき、以前のタイトルでも見つかります。アーカイブしたセッションもそのまま読めます。","de":"Per Tastenkürzel suchen, auch nach früheren Titeln, und archivierte Sitzungen direkt lesen.","es":"Busque con un atajo, también por títulos anteriores, y lea las sesiones archivadas sin restaurarlas.","fr":"Cherchez par raccourci, même par ancien titre, et lisez les sessions archivées sans les restaurer.","pt":"Busque por atalho, inclusive por títulos anteriores, e leia sessões arquivadas sem restaurá-las.","ru":"Ищите сочетанием клавиш, в том числе по прежним заголовкам, и читайте архивные сеансы, не восстанавливая их."},"members":["@miorin/dsh-workspace-switcher#enabled","@miorin/dsh-session-title-history#enabled","@miorin/dsh-archived-session-viewer#enabled"]},
  {"id":"changes","title":{"en":"Understand this turn’s changes","zh":"看透本轮改动","ja":"このターンの変更を読み解く","de":"Änderungen dieser Runde durchschauen","es":"Entender los cambios de este turno","fr":"Comprendre les modifications de ce tour","pt":"Entender as alterações deste turno","ru":"Разобраться в изменениях за ход"},"description":{"en":"The sidebar lists files read or changed this turn. The right panel shows diffs, commits, and branches.","zh":"左侧栏列出本轮读写过的文件，右侧栏查看差异、提交记录和分支。","ja":"サイドバーにこのターンで読み書きしたファイルが並び、右パネルで差分、コミット、ブランチを確認できます。","de":"Die Seitenleiste zeigt die in dieser Runde gelesenen und geänderten Dateien, das rechte Panel Unterschiede, Commits und Branches.","es":"La barra lateral muestra los archivos leídos o modificados en este turno; el panel derecho, las diferencias, las confirmaciones y las ramas.","fr":"Le volet gauche liste les fichiers lus ou modifiés pendant ce tour ; le panneau droit montre les différences, les commits et les branches.","pt":"A barra lateral lista os arquivos lidos ou alterados neste turno; o painel direito mostra diferenças, commits e branches.","ru":"На боковой панели — файлы, прочитанные или изменённые за этот ход, на правой — различия, коммиты и ветки."},"members":["@miorin/dsh-preview-file-navigation#enabled","@miorin/dsh-repo-atelier#enabled"]},
  {"id":"continue","title":{"en":"Carry context over","zh":"延续上文","ja":"文脈を引き継ぐ","de":"Kontext mitnehmen","es":"Conservar el contexto","fr":"Garder le contexte","pt":"Levar o contexto adiante","ru":"Сохранение контекста"},"description":{"en":"Restart from an earlier message, mention past sessions, or distill a long one. Archived originals stay readable.","zh":"从说错的那句重来，把旧会话引用进来，或把长会话提炼成短的。原会话归档后也能打开看。","ja":"以前のメッセージからやり直す、過去のセッションを引用する、長いセッションを短くまとめる。元のセッションはアーカイブ後も読めます。","de":"Ab einer früheren Nachricht neu beginnen, alte Sitzungen erwähnen oder eine lange verdichten. Archivierte Originale bleiben lesbar.","es":"Vuelva a empezar desde un mensaje anterior, mencione sesiones pasadas o condense una larga. Las originales archivadas se pueden seguir leyendo.","fr":"Repartez d’un message précédent, mentionnez d’anciennes sessions ou condensez-en une longue. Les originaux archivés restent lisibles.","pt":"Recomece de uma mensagem anterior, mencione sessões passadas ou condense uma longa. As originais arquivadas continuam legíveis.","ru":"Начните заново с прежнего сообщения, сошлитесь на прошлые сеансы или сожмите длинный. Архивные оригиналы можно читать."},"members":["@miorin/dsh-session-rewind#enabled","@miorin/dsh-session-mention#enabled","@miorin/dsh-session-distill#enabled","@miorin/dsh-archived-session-viewer#enabled"]},
  {"id":"session-list","title":{"en":"Trim the session list","zh":"精简会话列表","ja":"セッション一覧を絞り込む","de":"Sitzungsliste verschlanken","es":"Reducir la lista de sesiones","fr":"Alléger la liste des sessions","pt":"Enxugar a lista de sessões","ru":"Короткий список сеансов"},"description":{"en":"Sessions that are running, waiting for you, unread, or drafted stay in the list.","zh":"列表留下运行中、等你处理、未读和有草稿的会话。","ja":"実行中、対応待ち、未読、下書きのあるセッションが一覧に残ります。","de":"Laufende, wartende und ungelesene Sitzungen sowie solche mit Entwurf bleiben in der Liste.","es":"En la lista quedan las sesiones en curso, las que le esperan, las no leídas y las que tienen borrador.","fr":"La liste garde les sessions en cours, en attente, non lues ou avec brouillon.","pt":"Ficam na lista as sessões em execução, à sua espera, não lidas ou com rascunho.","ru":"В списке остаются сеансы, которые выполняются, ждут вас, не прочитаны или содержат черновик."},"members":["@miorin/dsh-session-list-toggle#enabled","@miorin/dsh-session-draft#enabled","@miorin/dsh-session-unread#enabled"]},
  {"id":"models","title":{"en":"Switch models and agents","zh":"切换模型与智能体","ja":"モデルとエージェントを切り替える","de":"Modelle und Agenten wechseln","es":"Cambiar de modelo y agente","fr":"Changer de modèle et d’agent","pt":"Trocar de modelo e agente","ru":"Смена моделей и агентов"},"description":{"en":"Save models and reasoning levels as presets and choose a default agent for new sessions in each workspace.","zh":"把常用模型和推理等级存成预设，为每个工作区的新会话指定默认智能体。","ja":"モデルと推論レベルをプリセットに保存し、ワークスペースごとに新しいセッションの既定のエージェントを選べます。","de":"Modelle und Denkstufen als Voreinstellungen speichern und für neue Sitzungen pro Arbeitsbereich einen Standardagenten wählen.","es":"Guarda modelos y niveles de razonamiento como preajustes y elige un agente predeterminado para las nuevas sesiones de cada espacio de trabajo.","fr":"Enregistrez les modèles et niveaux de raisonnement et choisissez un agent par défaut pour les nouvelles sessions de chaque espace de travail.","pt":"Salve modelos e níveis de raciocínio como predefinições e escolha um agente padrão para novas sessões em cada espaço de trabalho.","ru":"Сохраняйте модели и уровни рассуждения в наборах и выбирайте агента по умолчанию для новых сеансов в каждой рабочей области."},"members":["@miorin/dsh-model-presets#enabled","@miorin/dsh-workspace-default-preset#enabled"]},
  {"id":"reading","title":{"en":"Read diagrams, code size, and papers","zh":"看图表、代码量与共读","ja":"図・コード量・論文を読む","de":"Diagramme, Codeumfang und Texte lesen","es":"Ver diagramas, tamaño de código y documentos","fr":"Lire diagrammes, taille du code et articles","pt":"Ler diagramas, tamanho do código e artigos","ru":"Диаграммы, объём кода и совместное чтение"},"description":{"en":"Render Mermaid diagrams in chat and files, browse line counts by language, and co-read papers with the model on a shared canvas.","zh":"在对话和文件中渲染 Mermaid 图表，按语言看代码行数，并在共享画布上与模型共读论文。","ja":"会話やファイルで Mermaid 図を描画し、言語ごとの行数を見て、共有キャンバスで論文を一緒に読めます。","de":"Mermaid-Diagramme in Chat und Dateien darstellen, Codezeilen nach Sprache ansehen und Texte auf einer gemeinsamen Arbeitsfläche lesen.","es":"Muestre diagramas Mermaid en el chat y archivos, consulte líneas por lenguaje y lea documentos en un lienzo compartido.","fr":"Affichez des diagrammes Mermaid dans le chat et les fichiers, voyez les lignes par langage et lisez à deux sur un canevas partagé.","pt":"Exiba diagramas Mermaid em conversas e arquivos, veja linhas por linguagem e leia artigos em um canvas compartilhado.","ru":"Отображайте диаграммы Mermaid в чате и файлах, смотрите строки по языкам и читайте статьи с моделью на общем холсте."},"members":["@miorin/dsh-mermaid-render#chat","@miorin/dsh-mermaid-render#file","@miorin/dsh-iceberg#enabled","@miorin/dsh-resonance#enabled"]},
  {"id":"notes","title":{"en":"Jot notes and assist replies","zh":"随手记与对话辅助","ja":"メモと返信のアシスト","de":"Notizen und Antworthilfen","es":"Notas rápidas y ayuda en respuestas","fr":"Notes rapides et aide aux réponses","pt":"Notas rápidas e apoio às respostas","ru":"Заметки и помощь с ответами"},"description":{"en":"Keep workspace notes while the agent works, leave private session endings, get next-step suggestions, and translate messages on demand.","zh":"趁智能体工作时记便笺，给对话留私人结语，看下一步建议，并在需要时就地翻译消息。","ja":"作業中にメモを取り、セッションに個人用の結びを残し、次の提案を見て、必要なときだけメッセージを翻訳できます。","de":"Während der Arbeit Notizen festhalten, private Sitzungsenden setzen, nächste Schritte vorschlagen lassen und Nachrichten bei Bedarf übersetzen.","es":"Tome notas mientras trabaja el agente, añada cierres privados, reciba sugerencias y traduzca mensajes cuando lo necesite.","fr":"Prenez des notes pendant que l’agent travaille, ajoutez une conclusion privée, suivez des suggestions et traduisez les messages à la demande.","pt":"Anote enquanto o agente trabalha, deixe notas privadas no fim da sessão, veja sugestões e traduza mensagens sob demanda.","ru":"Делайте заметки во время работы агента, оставляйте личные итоги, получайте подсказки и переводите сообщения по нажатию."},"members":["@miorin/dsh-sideby-note#enabled","@miorin/dsh-session-caesura#enabled","@miorin/dsh-next-actions#enabled","@miorin/dsh-message-translate#enabled"]},
  {"id":"voice","title":{"en":"Voice dictation and text polish","zh":"语音听写与文字润色","ja":"音声入力と文章の推敲","de":"Spracheingabe und Textfeinschliff","es":"Dictado por voz y pulido de texto","fr":"Dictée vocale et retouche de texte","pt":"Ditado por voz e revisão de texto","ru":"Голосовой ввод и правка текста"},"description":{"en":"Transcribe speech locally, polish dictated or selected text, and proofread terms with a shared glossary. Download local models in plugin details after enabling.","zh":"本机转写语音，润色听写或选中文字，并用共享词库校对术语。启用后可在插件详情下载本地模型。","ja":"ローカルで音声を文字起こしし、口述や選択範囲を整え、共有用語集で校正します。有効化後にプラグイン詳細でモデルをダウンロードできます。","de":"Sprache lokal transkribieren, diktierten oder markierten Text glätten und Begriffe prüfen. Lokale Modelle nach dem Aktivieren in den Plugin-Details laden.","es":"Transcriba voz en local, pula texto dictado o seleccionado y revise términos. Descargue los modelos locales en los detalles tras activar.","fr":"Transcrivez en local, peaufinez le texte dicté ou sélectionné et vérifiez les termes. Téléchargez les modèles locaux dans les détails après activation.","pt":"Transcreva localmente, revise trechos ditados ou selecionados e confira termos. Baixe os modelos locais nos detalhes após ativar.","ru":"Распознавайте речь локально, правьте продиктованный или выделенный текст и проверяйте термины. Скачайте локальные модели в сведениях после включения."},"members":["@miorin/dsh-qwen3-asr#enabled","@miorin/dsh-dictation-refine#enabled","@miorin/dsh-draft-glossary#enabled"]},
  {"id":"mobile","title":{"en":"Use DSH on a phone","zh":"在手机上使用","ja":"スマートフォンで使う","de":"Auf dem Smartphone nutzen","es":"Usar DSH en el móvil","fr":"Utiliser DSH sur téléphone","pt":"Usar o DSH no celular","ru":"Работать с телефона"},"description":{"en":"Full-width sidebar, swipe back, and room below the iOS status bar. Other devices stay as they are.","zh":"侧栏铺满屏幕，从左边缘滑动返回，避开 iOS 顶部模糊带。其他设备不受影响。","ja":"サイドバーを全幅で表示し、左端からのスワイプで戻り、iOSの上部のぼかしを避けます。ほかのデバイスは変わりません。","de":"Seitenleiste in voller Breite, Zurückwischen und Abstand zur iOS-Statusleiste. Andere Geräte bleiben unverändert.","es":"Barra lateral a todo el ancho, deslizar para volver y margen bajo la barra de estado de iOS. Los demás dispositivos no cambian.","fr":"Volet pleine largeur, balayage pour revenir et marge sous la barre d’état d’iOS. Les autres appareils ne changent pas.","pt":"Barra lateral em largura total, deslizar para voltar e espaço abaixo da barra de status do iOS. Os outros dispositivos não mudam.","ru":"Боковая панель во всю ширину, возврат смахиванием и отступ под строкой состояния iOS. Другие устройства не меняются."},"members":["@miorin/dsh-mobile-utilities#full-sidebar","@miorin/dsh-mobile-utilities#swipe-back","@miorin/dsh-mobile-utilities#ios-top-clearance"]},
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

/** The flags of a bundled package (or one item in it). Installed versions that predate a flag fall back to it. */
export function fallbackFlagsOf(owner: string, locale: string, itemId?: string): Pick<ParsedSettingItem, 'cautions' | 'platforms'> {
  const entry = BUNDLED_PACKAGE_FALLBACKS[owner]
  if (!entry) return {}
  const raw = entry.declaration()
  const decl = parseDeclaration(raw, owner, locale, { strict: true })
  if (itemId !== undefined) {
    const found = decl.items.find(i => i.id === itemId)
    if (found) return { cautions: found.cautions, platforms: found.platforms }
    return parseFlags(isPlainObject(raw) ? raw.flags : undefined, locale)
  }
  return { cautions: decl.items[0]?.cautions, platforms: decl.items[0]?.platforms }
}

export function bundledInstallInfo(locale: string): Record<string, PackageInstallInfo> {
  return Object.fromEntries(FALLBACKS.map(p => [p.owner, {
    owner: p.owner,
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
