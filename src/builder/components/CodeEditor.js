/**
 * React wrapper around the vendored CodeMirror 5 editor.
 */
import { useEffect, useRef } from '@wordpress/element';

const MODES = {
	html: { mode: 'htmlmixed', autoCloseTags: true },
	css: { mode: 'css', autoCloseBrackets: true },
	js: { mode: 'javascript', autoCloseBrackets: true },
};

const normalizeNewlines = ( value ) => String( value ?? '' ).replace( /\r\n?/g, '\n' );

/**
 * Code editor.
 *
 * Only real user edits call onChange, so a loaded value (which may use CRLF
 * line endings) stays byte-identical until it is actually edited.
 *
 * @param {Object}   props
 * @param {string}   props.value     Value.
 * @param {string}   props.language  html|css|js.
 * @param {Function} props.onChange  Called with the new value on user edits.
 * @param {Function} props.onReady   Receives the CodeMirror instance.
 * @param {boolean}  props.visible   Whether the editor is shown (refreshes layout when it becomes visible).
 * @param {string}   props.label     Accessible label.
 */
export default function CodeEditor( { value, language, onChange, onReady, visible, label } ) {
	const containerRef = useRef( null );
	const editorRef = useRef( null );
	const onChangeRef = useRef( onChange );

	onChangeRef.current = onChange;

	useEffect( () => {
		if ( ! window.CodeMirror || ! containerRef.current ) {
			return undefined;
		}

		const editor = window.CodeMirror( containerRef.current, {
			value: value ?? '',
			lineNumbers: true,
			theme: 'nord',
			lineWrapping: true,
			indentUnit: 2,
			tabSize: 2,
			indentWithTabs: false,
			matchBrackets: true,
			dragDrop: true,
			extraKeys: { 'Ctrl-Space': 'autocomplete' },
			screenReaderLabel: label,
			...MODES[ language ],
		} );

		editor.on( 'change', ( instance, change ) => {
			if ( change.origin !== 'setValue' ) {
				onChangeRef.current( instance.getValue() );
			}
		} );

		editorRef.current = editor;

		if ( onReady ) {
			onReady( editor );
		}

		return () => {
			editorRef.current = null;
			const wrapper = editor.getWrapperElement();

			if ( wrapper && wrapper.parentNode ) {
				wrapper.parentNode.removeChild( wrapper );
			}
		};
		// Created once; value updates are handled below.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	useEffect( () => {
		const editor = editorRef.current;

		if ( editor && normalizeNewlines( value ) !== normalizeNewlines( editor.getValue() ) ) {
			editor.setValue( value ?? '' );
		}
	}, [ value ] );

	useEffect( () => {
		if ( visible && editorRef.current ) {
			editorRef.current.refresh();
		}
	}, [ visible ] );

	// CodeMirror only measures itself on refresh; redo it when the box changes
	// size (problem list shown, preview resized, sidebar dragged).
	useEffect( () => {
		const container = containerRef.current;

		if ( ! container || typeof window.ResizeObserver !== 'function' ) {
			return undefined;
		}

		let frame = 0;
		const observer = new window.ResizeObserver( () => {
			window.cancelAnimationFrame( frame );
			frame = window.requestAnimationFrame( () => {
				if ( editorRef.current && container.offsetHeight ) {
					editorRef.current.refresh();
				}
			} );
		} );

		observer.observe( container );

		return () => {
			window.cancelAnimationFrame( frame );
			observer.disconnect();
		};
	}, [] );

	if ( ! window.CodeMirror ) {
		return (
			<textarea
				className="scmb-code-fallback"
				aria-label={ label }
				value={ value ?? '' }
				onChange={ ( event ) => onChange( event.target.value ) }
			/>
		);
	}

	return <div className="scmb-code-editor" ref={ containerRef } />;
}
