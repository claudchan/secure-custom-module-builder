/**
 * Module builder app shell.
 */
import { __, sprintf } from '@wordpress/i18n';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from '@wordpress/element';
import { Notice, Spinner } from '@wordpress/components';
import { fetchModule, fetchModules, getConfig, saveModule } from '../api';
import { historyReducer, initialHistory } from '../history';
import {
	documentToPayload,
	isOn,
	moduleToDocument,
	newDocument,
	nodeToRow,
	validateDocument,
} from '../lib/model';
import { normalizeModuleKey } from '../lib/names';
import { checkTemplate } from '../lib/templateCheck';
import { findNode, nodeAtPath, pathOf } from '../lib/tree';
import CodePanels from './CodePanels';
import Dashicon from './Dashicon';
import FieldsPanel from './FieldsPanel';
import ModuleList from './ModuleList';
import PreviewPane from './PreviewPane';
import SettingsPanel from './SettingsPanel';
import TopBar from './TopBar';

const EMPTY_CODE = { module_html: '', module_css: '', module_js: '' };

const signature = ( doc, code ) => JSON.stringify( documentToPayload( doc, code ) );

/**
 * Read a UI preference from localStorage.
 *
 * @param {string} key      Key.
 * @param {*}      fallback Default.
 * @return {*} Value.
 */
function readPref( key, fallback ) {
	try {
		const value = window.localStorage.getItem( 'scmbBuilder.' + key );
		return null === value ? fallback : JSON.parse( value );
	} catch ( error ) {
		return fallback;
	}
}

/**
 * Save a UI preference to localStorage.
 *
 * @param {string} key   Key.
 * @param {*}      value Value.
 */
function writePref( key, value ) {
	try {
		window.localStorage.setItem( 'scmbBuilder.' + key, JSON.stringify( value ) );
	} catch ( error ) {
		// Ignore storage errors.
	}
}

/**
 * Builder URL for a module.
 *
 * @param {number} id Module ID.
 * @return {string} URL.
 */
function moduleUrl( id ) {
	const url = new URL( getConfig().builderUrl, window.location.href );
	url.searchParams.set( 'module', String( id ) );
	return url.toString();
}

/**
 * Drag handle that resizes the preview pane height.
 *
 * @param {Object}   props
 * @param {number}   props.height   Current height.
 * @param {Function} props.onResize ( height ) => void.
 */
function PreviewResizer( { height, onResize } ) {
	const startDrag = ( event ) => {
		event.preventDefault();
		const startY = event.clientY;
		const startHeight = height;
		const target = event.currentTarget;

		target.setPointerCapture( event.pointerId );

		const move = ( moveEvent ) => {
			const max = window.innerHeight - 220;
			onResize( Math.max( 160, Math.min( max, startHeight + ( startY - moveEvent.clientY ) ) ) );
		};

		const stop = () => {
			target.removeEventListener( 'pointermove', move );
			target.removeEventListener( 'pointerup', stop );
			target.removeEventListener( 'pointercancel', stop );
		};

		target.addEventListener( 'pointermove', move );
		target.addEventListener( 'pointerup', stop );
		target.addEventListener( 'pointercancel', stop );
	};

	return (
		<div
			className="scmb-resizer"
			role="separator"
			aria-orientation="horizontal"
			aria-label={ __( 'Resize preview', 'secure-custom-module-builder' ) }
			aria-valuenow={ height }
			tabIndex={ 0 }
			onPointerDown={ startDrag }
			onKeyDown={ ( event ) => {
				if ( event.key === 'ArrowUp' ) {
					event.preventDefault();
					onResize( height + 20 );
				} else if ( event.key === 'ArrowDown' ) {
					event.preventDefault();
					onResize( Math.max( 160, height - 20 ) );
				}
			} }
		/>
	);
}

const SIDEBAR_MIN = 300;
const SIDEBAR_MAX = 640;

const clampSidebar = ( width ) =>
	Math.round( Math.max( SIDEBAR_MIN, Math.min( SIDEBAR_MAX, window.innerWidth - 480, width ) ) );

/**
 * Drag handle on the sidebar's left edge that resizes its width.
 *
 * @param {Object}   props
 * @param {number}   props.width    Current width.
 * @param {Function} props.onResize ( width ) => void.
 */
function SidebarResizer( { width, onResize } ) {
	const startDrag = ( event ) => {
		event.preventDefault();
		const startX = event.clientX;
		const startWidth = width;
		const target = event.currentTarget;

		target.setPointerCapture( event.pointerId );
		document.body.classList.add( 'scmb-is-resizing' );

		const move = ( moveEvent ) => onResize( clampSidebar( startWidth + ( startX - moveEvent.clientX ) ) );

		const stop = () => {
			document.body.classList.remove( 'scmb-is-resizing' );
			target.removeEventListener( 'pointermove', move );
			target.removeEventListener( 'pointerup', stop );
			target.removeEventListener( 'pointercancel', stop );
		};

		target.addEventListener( 'pointermove', move );
		target.addEventListener( 'pointerup', stop );
		target.addEventListener( 'pointercancel', stop );
	};

	return (
		<div
			className="scmb-resizer scmb-resizer--vertical"
			role="separator"
			aria-orientation="vertical"
			aria-label={ __( 'Resize fields panel', 'secure-custom-module-builder' ) }
			aria-valuenow={ width }
			aria-valuemin={ SIDEBAR_MIN }
			aria-valuemax={ SIDEBAR_MAX }
			tabIndex={ 0 }
			title={ __( 'Drag to resize. Double-click to reset.', 'secure-custom-module-builder' ) }
			onPointerDown={ startDrag }
			onDoubleClick={ () => onResize( 360 ) }
			onKeyDown={ ( event ) => {
				if ( event.key === 'ArrowLeft' ) {
					event.preventDefault();
					onResize( clampSidebar( width + 20 ) );
				} else if ( event.key === 'ArrowRight' ) {
					event.preventDefault();
					onResize( clampSidebar( width - 20 ) );
				}
			} }
		/>
	);
}

export default function App() {
	const config = getConfig();
	const [ moduleId, setModuleId ] = useState( config.moduleId || 0 );
	const [ history, dispatch ] = useReducer( historyReducer, initialHistory );
	const doc = history.present;
	const [ code, setCode ] = useState( EMPTY_CODE );
	const [ savedSig, setSavedSig ] = useState( null );
	const [ savedKey, setSavedKey ] = useState( null );
	const [ classicUrl, setClassicUrl ] = useState( config.classicUrl );
	const [ thumbnailUrl, setThumbnailUrl ] = useState( '' );
	const [ jsApproved, setJsApproved ] = useState( true );
	const [ selectedId, setSelectedId ] = useState( null );
	const [ fieldOpen, setFieldOpen ] = useState( false );
	const [ loadError, setLoadError ] = useState( null );
	const [ notice, setNotice ] = useState( null );
	const [ isSaving, setIsSaving ] = useState( false );
	const [ modules, setModules ] = useState( null );
	const [ listOpen, setListOpen ] = useState( () => readPref( 'listOpen', true ) );
	const [ previewOpen, setPreviewOpen ] = useState( () => readPref( 'previewOpen', true ) );
	const [ previewHeight, setPreviewHeight ] = useState( () => readPref( 'previewHeight', 320 ) );
	const [ sidebarTab, setSidebarTab ] = useState( 'fields' );
	const [ htmlOpenRequest, setHtmlOpenRequest ] = useState( 0 );
	const [ showAllErrors, setShowAllErrors ] = useState( false );
	const [ sidebarWidth, setSidebarWidth ] = useState( () => clampSidebar( readPref( 'sidebarWidth', 360 ) ) );
	const htmlEditorRef = useRef( null );
	const [ htmlEditorReady, setHtmlEditorReady ] = useState( false );
	// The module list is hidden while a field's settings are open, then comes back.
	const listAutoHidden = useRef( false );

	const openField = useCallback( ( id ) => {
		setSelectedId( id );
		setFieldOpen( !! id );
	}, [] );

	useEffect( () => {
		if ( fieldOpen && listOpen ) {
			listAutoHidden.current = true;
			setListOpen( false );
		} else if ( ! fieldOpen && listAutoHidden.current ) {
			listAutoHidden.current = false;
			setListOpen( true );
		}
		// Only reacts to the field opening or closing.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ fieldOpen ] );

	useEffect( () => {
		if ( ! listAutoHidden.current ) {
			writePref( 'listOpen', listOpen );
		}
	}, [ listOpen ] );
	useEffect( () => writePref( 'sidebarWidth', sidebarWidth ), [ sidebarWidth ] );
	useEffect( () => writePref( 'previewOpen', previewOpen ), [ previewOpen ] );
	useEffect( () => writePref( 'previewHeight', previewHeight ), [ previewHeight ] );

	const applyModule = useCallback( ( module, selectionPath ) => {
		const nextDoc = moduleToDocument( module );
		const nextCode = { ...EMPTY_CODE, ...module.template };

		dispatch( { type: 'reset', doc: nextDoc } );
		setCode( nextCode );
		setSavedSig( signature( nextDoc, nextCode ) );
		setSavedKey( module.config.module_key || null );
		setClassicUrl( module.classicUrl );
		setThumbnailUrl( module.previewImageUrl || '' );
		setJsApproved( module.jsApproved !== false );

		const reselected = selectionPath ? nodeAtPath( nextDoc.fields, selectionPath ) : null;
		setSelectedId( reselected ? reselected.id : null );

		if ( ! reselected ) {
			setFieldOpen( false );
		}
	}, [] );

	useEffect( () => {
		fetchModules()
			.then( setModules )
			.catch( () => setModules( [] ) );

		if ( moduleId ) {
			fetchModule( moduleId )
				.then( ( module ) => applyModule( module ) )
				.catch( ( error ) => setLoadError( error.message || __( 'The module could not be loaded.', 'secure-custom-module-builder' ) ) );
		} else {
			const fresh = newDocument();
			dispatch( { type: 'reset', doc: fresh } );
			setCode( EMPTY_CODE );
			setSavedSig( signature( fresh, EMPTY_CODE ) );
		}
		// Loads once; switching modules navigates to a new page.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	const currentSig = useMemo( () => ( doc ? signature( doc, code ) : null ), [ doc, code ] );
	const isDirty = !! doc && currentSig !== savedSig;
	const validation = useMemo( () => ( doc ? validateDocument( doc ) : { errors: [] } ), [ doc ] );

	// Undo or a reload can remove the open field; go back to the list then.
	useEffect( () => {
		if ( fieldOpen && doc && ( ! selectedId || ! findNode( doc.fields, selectedId ) ) ) {
			setFieldOpen( false );
		}
	}, [ fieldOpen, doc, selectedId ] );

	useEffect( () => {
		const warn = ( event ) => {
			if ( isDirty ) {
				event.preventDefault();
				event.returnValue = '';
			}
		};

		window.addEventListener( 'beforeunload', warn );
		return () => window.removeEventListener( 'beforeunload', warn );
	}, [ isDirty ] );

	const editDoc = useCallback( ( updater, key ) => dispatch( { type: 'edit', updater, key } ), [] );

	const onFieldsChange = useCallback(
		( updater, key ) =>
			editDoc( ( current ) => {
				const fields = updater( current.fields );
				return fields === current.fields ? current : { ...current, fields };
			}, key ? 'field:' + key : undefined ),
		[ editDoc ]
	);

	const onConfigChange = useCallback(
		( changes, key ) =>
			editDoc( ( current ) => {
				const unchanged = Object.keys( changes ).every( ( name ) => current.config[ name ] === changes[ name ] );
				return unchanged ? current : { ...current, config: { ...current.config, ...changes } };
			}, key ? 'config:' + key : undefined ),
		[ editDoc ]
	);

	const onTitleChange = ( title ) =>
		editDoc( ( current ) => {
			const nextConfig = { ...current.config };

			// Keep the block name following the module name until it is set separately.
			if ( ! nextConfig.module_label || nextConfig.module_label === current.title ) {
				nextConfig.module_label = title;
			}

			// New modules get a key from their name until the key is set separately.
			if ( ! moduleId && ( ! nextConfig.module_key || nextConfig.module_key === normalizeModuleKey( current.title ) ) ) {
				nextConfig.module_key = normalizeModuleKey( title );
			}

			return { ...current, title, config: nextConfig };
		}, 'title' );

	const save = ( status ) => {
		if ( ! doc || isSaving ) {
			return;
		}

		const target = status ? { ...doc, status } : doc;
		const { errors } = validateDocument( target );

		if ( errors.length ) {
			setShowAllErrors( true );
			setNotice( {
				status: 'error',
				message:
					errors.length > 1
						? sprintf(
								/* translators: 1: first problem, 2: number of other problems. */
								__( '%1$s (and %2$d more problems)', 'secure-custom-module-builder' ),
								errors[ 0 ].message,
								errors.length - 1
						  )
						: errors[ 0 ].message,
			} );

			const firstFieldError = errors.find( ( error ) => error.id );

			if ( firstFieldError ) {
				setSidebarTab( 'fields' );
				openField( firstFieldError.id );
			}

			return;
		}

		const selectionPath = selectedId ? pathOf( doc.fields, selectedId ) : null;

		setIsSaving( true );
		setNotice( null );

		saveModule( moduleId, documentToPayload( target, code ) )
			.then( ( module ) => {
				applyModule( module, selectionPath );
				setShowAllErrors( false );

				if ( ! moduleId ) {
					setModuleId( module.id );
					window.history.replaceState( null, '', moduleUrl( module.id ) );
				}

				const savedMessage =
					status === 'publish' && doc.status !== 'publish'
						? __( 'Module published.', 'secure-custom-module-builder' )
						: __( 'Module saved.', 'secure-custom-module-builder' );
				const requestedKey = normalizeModuleKey( target.config.module_key );
				const storedKey = module.config.module_key;

				// The server makes keys unique; say so when it had to change the one asked for.
				if ( requestedKey && storedKey && requestedKey !== storedKey ) {
					setNotice( {
						status: 'warning',
						message:
							savedMessage +
							' ' +
							sprintf(
								/* translators: 1: requested module key, 2: key that was saved. */
								__( 'The module key "%1$s" is already used by another module, so this module was saved with the key "%2$s".', 'secure-custom-module-builder' ),
								requestedKey,
								storedKey
							),
					} );
				} else {
					setNotice( { status: 'success', message: savedMessage } );
				}

				fetchModules().then( setModules ).catch( () => {} );
			} )
			.catch( ( error ) =>
				setNotice( { status: 'error', message: error.message || __( 'Saving failed. Please try again.', 'secure-custom-module-builder' ) } )
			)
			.finally( () => setIsSaving( false ) );
	};

	const saveRef = useRef( save );
	saveRef.current = save;

	useEffect( () => {
		const onKeyDown = ( event ) => {
			const mod = event.ctrlKey || event.metaKey;

			if ( ! mod ) {
				return;
			}

			const key = event.key.toLowerCase();

			if ( key === 's' ) {
				event.preventDefault();
				saveRef.current();
				return;
			}

			const target = event.target;
			const inText =
				target &&
				( target.closest( '.CodeMirror' ) ||
					[ 'INPUT', 'TEXTAREA', 'SELECT' ].includes( target.tagName ) ||
					target.isContentEditable );

			if ( inText ) {
				return;
			}

			if ( key === 'z' ) {
				event.preventDefault();
				dispatch( { type: event.shiftKey ? 'redo' : 'undo' } );
			} else if ( key === 'y' ) {
				event.preventDefault();
				dispatch( { type: 'redo' } );
			}
		};

		window.addEventListener( 'keydown', onKeyDown );
		return () => window.removeEventListener( 'keydown', onKeyDown );
	}, [] );

	useEffect( () => {
		if ( notice && notice.status === 'success' ) {
			const timer = window.setTimeout( () => setNotice( null ), 3000 );
			return () => window.clearTimeout( timer );
		}

		return undefined;
	}, [ notice ] );

	const insertSnippet = ( snippet ) => {
		setHtmlOpenRequest( ( count ) => count + 1 );

		const editor = htmlEditorRef.current;

		if ( editor ) {
			window.setTimeout( () => {
				editor.refresh();
				editor.replaceSelection( snippet );
				editor.focus();
			}, 0 );
		} else {
			setCode( ( current ) => ( { ...current, module_html: current.module_html + snippet } ) );
		}
	};

	const previewPayload = useMemo(
		() =>
			doc
				? {
						html: code.module_html,
						css: code.module_css,
						js: code.module_js,
						compact: isOn( doc.config.module_compact_code ),
						fields: doc.fields.map( ( node ) => nodeToRow( node ).values ),
				  }
				: null,
		[ doc, code ]
	);

	// Check the template once typing pauses, so half-typed tags don't flash warnings.
	const [ checkedHtml, setCheckedHtml ] = useState( null );

	useEffect( () => {
		const timer = window.setTimeout( () => setCheckedHtml( code.module_html ), checkedHtml === null ? 0 : 700 );
		return () => window.clearTimeout( timer );
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ code.module_html ] );

	const htmlProblems = useMemo(
		// Keeps the last result while typing, so the list doesn't jump on every key.
		() => ( doc && checkedHtml ? checkTemplate( checkedHtml, doc.fields ) : [] ),
		[ checkedHtml, doc ]
	);

	// Tint the lines with tag problems in the HTML editor.
	useEffect( () => {
		const editor = htmlEditorRef.current;

		if ( ! editor ) {
			return undefined;
		}

		const handles = [ ...new Set( htmlProblems.map( ( problem ) => problem.line - 1 ) ) ]
			.filter( ( line ) => line < editor.lineCount() )
			.map( ( line ) => editor.addLineClass( line, 'background', 'scmb-cm-problem' ) );

		return () => handles.forEach( ( handle ) => editor.removeLineClass( handle, 'background', 'scmb-cm-problem' ) );
	}, [ htmlProblems, htmlEditorReady ] );

	const jumpToHtml = ( line, ch ) => {
		const editor = htmlEditorRef.current;

		if ( ! editor ) {
			return;
		}

		editor.focus();
		editor.setCursor( { line: line - 1, ch } );
		editor.scrollIntoView( null, 60 );
	};

	if ( loadError ) {
		return (
			<div className="scmb-app scmb-app--message">
				<Notice status="error" isDismissible={ false }>
					{ loadError }
				</Notice>
				<p>
					<a href={ config.listUrl }>{ __( 'Back to modules', 'secure-custom-module-builder' ) }</a>
				</p>
			</div>
		);
	}

	if ( ! doc ) {
		return (
			<div className="scmb-app scmb-app--message">
				<Spinner />
			</div>
		);
	}

	const visibleErrors = showAllErrors ? validation.errors : [];

	return (
		<div className="scmb-app">
			<TopBar
				doc={ doc }
				onTitleChange={ onTitleChange }
				onActiveChange={ ( active ) => onConfigChange( { module_status: active ? '1' : '0' } ) }
				canUndo={ history.past.length > 0 }
				canRedo={ history.future.length > 0 }
				onUndo={ () => dispatch( { type: 'undo' } ) }
				onRedo={ () => dispatch( { type: 'redo' } ) }
				previewOpen={ previewOpen }
				onTogglePreview={ () => setPreviewOpen( ! previewOpen ) }
				isDirty={ isDirty }
				isSaving={ isSaving }
				onSave={ save }
			/>

			{ notice ? (
				<div className="scmb-app__notice">
					<Notice status={ notice.status } onRemove={ () => setNotice( null ) }>
						{ notice.message }
					</Notice>
				</div>
			) : null }

			<div className="scmb-workspace">
				{ listOpen ? (
					<ModuleList modules={ modules } currentId={ moduleId } onCollapse={ () => setListOpen( false ) } />
				) : (
					<button
						type="button"
						className="scmb-modules-collapsed"
						onClick={ () => {
							listAutoHidden.current = false;
							setListOpen( true );
						} }
						aria-label={ __( 'Show module list', 'secure-custom-module-builder' ) }
						title={ __( 'Show module list', 'secure-custom-module-builder' ) }
					>
						<Dashicon icon="arrow-right-alt2" />
					</button>
				) }

				<main className="scmb-center">
					<div className="scmb-center__code">
						<CodePanels
							code={ code }
							onChange={ ( key, value ) => setCode( ( current ) => ( { ...current, [ key ]: value } ) ) }
							onHtmlReady={ ( editor ) => {
								htmlEditorRef.current = editor;
								setHtmlEditorReady( true );
							} }
							htmlOpenRequest={ htmlOpenRequest }
							htmlProblems={ htmlProblems }
							onJumpTo={ jumpToHtml }
							jsNotice={
								! jsApproved && String( code.module_js ).trim()
									? config.canApproveScripts
										? __( 'Site visitors do not run this JavaScript yet. Save the module to make it live.', 'secure-custom-module-builder' )
										: __( 'This JavaScript runs for administrators only until an administrator saves the module.', 'secure-custom-module-builder' )
									: null
							}
						/>
					</div>
					{ previewOpen ? (
						<>
							<PreviewResizer height={ previewHeight } onResize={ setPreviewHeight } />
							<div className="scmb-center__preview" style={ { height: previewHeight } }>
								<PreviewPane payload={ previewPayload } />
							</div>
						</>
					) : null }
				</main>

				<SidebarResizer width={ sidebarWidth } onResize={ setSidebarWidth } />

				<aside
					className="scmb-sidebar"
					style={ { flexBasis: sidebarWidth } }
					aria-label={ __( 'Module fields and settings', 'secure-custom-module-builder' ) }
				>
					<div className="scmb-tabs" role="tablist">
						{ [
							[ 'fields', __( 'Fields', 'secure-custom-module-builder' ) ],
							[ 'settings', __( 'Settings', 'secure-custom-module-builder' ) ],
						].map( ( [ key, label ] ) => (
							<button
								key={ key }
								type="button"
								role="tab"
								id={ 'scmb-tab-' + key }
								aria-selected={ sidebarTab === key }
								aria-controls={ 'scmb-tabpanel-' + key }
								className={ 'scmb-tabs__tab' + ( sidebarTab === key ? ' is-active' : '' ) }
								onClick={ () => setSidebarTab( key ) }
							>
								{ label }
								{ key === 'fields' && visibleErrors.length ? <span className="scmb-tabs__error">{ visibleErrors.length }</span> : null }
							</button>
						) ) }
					</div>
					<div
						className="scmb-sidebar__panel"
						role="tabpanel"
						id={ 'scmb-tabpanel-' + sidebarTab }
						aria-labelledby={ 'scmb-tab-' + sidebarTab }
					>
						{ sidebarTab === 'fields' ? (
							<FieldsPanel
								fields={ doc.fields }
								onFieldsChange={ onFieldsChange }
								selectedId={ selectedId }
								fieldOpen={ fieldOpen }
								onSelect={ openField }
								onBack={ () => setFieldOpen( false ) }
								errors={ visibleErrors }
								isSavedModule={ !! moduleId }
								onInsertSnippet={ insertSnippet }
							/>
						) : (
							<SettingsPanel
								config={ doc.config }
								onConfigChange={ onConfigChange }
								thumbnailUrl={ thumbnailUrl }
								onThumbnailUrl={ setThumbnailUrl }
								savedKey={ moduleId ? savedKey : null }
								classicUrl={ moduleId ? classicUrl : null }
							/>
						) }
					</div>
				</aside>
			</div>
		</div>
	);
}
