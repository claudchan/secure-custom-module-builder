/**
 * Collapsible HTML / CSS / JavaScript editors.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import { useState, useEffect } from '@wordpress/element';
import CodeEditor from './CodeEditor';
import Dashicon from './Dashicon';

const PANELS = [
	{ key: 'module_html', language: 'html', label: __( 'HTML template', 'secure-custom-module-builder' ) },
	{ key: 'module_css', language: 'css', label: __( 'CSS', 'secure-custom-module-builder' ) },
	{ key: 'module_js', language: 'js', label: __( 'JavaScript', 'secure-custom-module-builder' ) },
];

const STORAGE_KEY = 'scmbBuilderOpenPanels';

function loadOpenPanels() {
	try {
		const stored = JSON.parse( window.localStorage.getItem( STORAGE_KEY ) );

		if ( stored && typeof stored === 'object' ) {
			return { module_html: true, module_css: false, module_js: false, ...stored };
		}
	} catch ( error ) {
		// Ignore unreadable storage.
	}

	return { module_html: true, module_css: false, module_js: false };
}

/**
 * @param {Object}   props
 * @param {Object}   props.code        { module_html, module_css, module_js }.
 * @param {Function} props.onChange    ( key, value ) => void.
 * @param {Function} props.onHtmlReady Receives the HTML CodeMirror instance.
 * @param {number}   props.htmlOpenRequest Incremented to force the HTML panel open.
 * @param {?string}  props.jsNotice    Note shown on the JavaScript panel (e.g. not yet approved).
 * @param {Object[]} props.htmlProblems Template tag problems: { line, ch, message }.
 * @param {Function} props.onJumpTo    ( line, ch ) => void, moves the HTML cursor there.
 */
export default function CodePanels( { code, onChange, onHtmlReady, htmlOpenRequest, jsNotice, htmlProblems = [], onJumpTo } ) {
	const [ problemsOpen, setProblemsOpen ] = useState( true );
	const [ open, setOpen ] = useState( loadOpenPanels );

	useEffect( () => {
		if ( htmlOpenRequest ) {
			setOpen( ( current ) => ( current.module_html ? current : { ...current, module_html: true } ) );
		}
	}, [ htmlOpenRequest ] );

	useEffect( () => {
		try {
			window.localStorage.setItem( STORAGE_KEY, JSON.stringify( open ) );
		} catch ( error ) {
			// Ignore storage errors.
		}
	}, [ open ] );

	return (
		<div className="scmb-code-panels">
			{ PANELS.map( ( panel ) => {
				const isOpen = !! open[ panel.key ];
				const lines = String( code[ panel.key ] || '' ).split( /\r\n|\r|\n/ ).length;
				const isEmpty = ! String( code[ panel.key ] || '' ).trim();

				return (
					<section
						key={ panel.key }
						className={ 'scmb-code-panel' + ( isOpen ? ' is-open' : '' ) }
					>
						<h2 className="scmb-code-panel__header">
							<button
								type="button"
								aria-expanded={ isOpen }
								onClick={ () => setOpen( { ...open, [ panel.key ]: ! isOpen } ) }
							>
								<Dashicon icon={ isOpen ? 'arrow-down-alt2' : 'arrow-right-alt2' } />
								<span>{ panel.label }</span>
								{ panel.key === 'module_html' && htmlProblems.length ? (
									<span className="scmb-code-panel__warning">
										<Dashicon icon="warning" />
										{ sprintf(
											/* translators: %d: number of template tag problems. */
											_n( '%d tag problem', '%d tag problems', htmlProblems.length, 'secure-custom-module-builder' ),
											htmlProblems.length
										) }
									</span>
								) : null }
								{ panel.key === 'module_js' && jsNotice ? (
									<span className="scmb-code-panel__warning" title={ jsNotice }>
										<Dashicon icon="warning" />
									</span>
								) : null }
								<span className="scmb-code-panel__meta">
									{ isEmpty
										? __( 'empty', 'secure-custom-module-builder' )
										: lines + ' ' + __( 'lines', 'secure-custom-module-builder' ) }
								</span>
							</button>
						</h2>
						<div className="scmb-code-panel__body" hidden={ ! isOpen }>
							{ panel.key === 'module_html' && htmlProblems.length ? (
								<div className="scmb-template-problems">
									<button
										type="button"
										className="scmb-template-problems__toggle"
										aria-expanded={ problemsOpen }
										onClick={ () => setProblemsOpen( ! problemsOpen ) }
									>
										<Dashicon icon={ problemsOpen ? 'arrow-down-alt2' : 'arrow-right-alt2' } />
										{ __( 'These tags will not render as intended. Saving still works.', 'secure-custom-module-builder' ) }
									</button>
									{ problemsOpen ? (
										<ul>
											{ htmlProblems.map( ( problem, i ) => (
												<li key={ i }>
													<button type="button" onClick={ () => onJumpTo && onJumpTo( problem.line, problem.ch ) }>
														{ sprintf(
															/* translators: %d: line number. */
															__( 'Line %d', 'secure-custom-module-builder' ),
															problem.line
														) }
													</button>
													<span>{ problem.message }</span>
												</li>
											) ) }
										</ul>
									) : null }
								</div>
							) : null }
							{ panel.key === 'module_js' && jsNotice ? (
								<p className="scmb-code-panel__notice" role="status">
									{ jsNotice }
								</p>
							) : null }
							<CodeEditor
								value={ code[ panel.key ] }
								language={ panel.language }
								label={ panel.label }
								visible={ isOpen }
								onChange={ ( value ) => onChange( panel.key, value ) }
								onReady={ panel.key === 'module_html' ? onHtmlReady : undefined }
							/>
						</div>
					</section>
				);
			} ) }
		</div>
	);
}
