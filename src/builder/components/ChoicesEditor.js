/**
 * Editable list of select choices (value + label rows).
 */
import { __, sprintf } from '@wordpress/i18n';
import { Button } from '@wordpress/components';
import { cleanChoiceLabel } from '../lib/dsl';
import { normalizeFieldName, normalizeFieldNameWhileTyping } from '../lib/names';
import Dashicon from './Dashicon';

/**
 * @param {Object}   props
 * @param {Array}    props.choices  [{ value, label }].
 * @param {Function} props.onChange ( choices ) => void.
 */
export default function ChoicesEditor( { choices, onChange } ) {
	const update = ( index, patch ) => {
		if ( Object.keys( patch ).every( ( key ) => choices[ index ][ key ] === patch[ key ] ) ) {
			return;
		}

		onChange( choices.map( ( choice, i ) => ( i === index ? { ...choice, ...patch } : choice ) ) );
	};

	const move = ( index, direction ) => {
		const target = index + direction;

		if ( target < 0 || target >= choices.length ) {
			return;
		}

		const copy = [ ...choices ];
		[ copy[ index ], copy[ target ] ] = [ copy[ target ], copy[ index ] ];
		onChange( copy );
	};

	const add = () => {
		const next = choices.length + 1;
		onChange( [
			...choices,
			{
				value: 'option_' + next,
				label: sprintf(
					/* translators: %d: choice number. */
					__( 'Option %d', 'secure-custom-module-builder' ),
					next
				),
			},
		] );
	};

	return (
		<fieldset className="scmb-choices">
			<legend>{ __( 'Choices', 'secure-custom-module-builder' ) }</legend>
			{ choices.length ? (
				<div className="scmb-choices__head" aria-hidden="true">
					<span>{ __( 'Label', 'secure-custom-module-builder' ) }</span>
					<span>{ __( 'Value', 'secure-custom-module-builder' ) }</span>
				</div>
			) : null }
			{ choices.map( ( choice, index ) => (
				<div className="scmb-choices__row" key={ index }>
					<input
						type="text"
						className="scmb-input"
						value={ choice.label }
						aria-label={ sprintf(
							/* translators: %d: choice number. */
							__( 'Choice %d label', 'secure-custom-module-builder' ),
							index + 1
						) }
						onChange={ ( event ) => update( index, { label: event.target.value.replace( /[|,\r\n]+/g, ' ' ) } ) }
						onBlur={ () => update( index, { label: cleanChoiceLabel( choice.label ) } ) }
					/>
					<input
						type="text"
						className="scmb-input scmb-input--code"
						value={ choice.value }
						aria-label={ sprintf(
							/* translators: %d: choice number. */
							__( 'Choice %d value', 'secure-custom-module-builder' ),
							index + 1
						) }
						onChange={ ( event ) => update( index, { value: normalizeFieldNameWhileTyping( event.target.value ) } ) }
						onBlur={ () => update( index, { value: normalizeFieldName( choice.value ) } ) }
					/>
					<div className="scmb-choices__actions">
						<Button size="small" onClick={ () => move( index, -1 ) } disabled={ index === 0 } label={ __( 'Move up', 'secure-custom-module-builder' ) }>
							<Dashicon icon="arrow-up-alt2" />
						</Button>
						<Button size="small" onClick={ () => move( index, 1 ) } disabled={ index === choices.length - 1 } label={ __( 'Move down', 'secure-custom-module-builder' ) }>
							<Dashicon icon="arrow-down-alt2" />
						</Button>
						<Button size="small" isDestructive onClick={ () => onChange( choices.filter( ( c, i ) => i !== index ) ) } label={ __( 'Remove choice', 'secure-custom-module-builder' ) }>
							<Dashicon icon="no-alt" />
						</Button>
					</div>
				</div>
			) ) }
			<Button variant="secondary" size="small" onClick={ add }>
				{ __( 'Add choice', 'secure-custom-module-builder' ) }
			</Button>
			<p className="scmb-help">{ __( 'Commas and | are not allowed in labels.', 'secure-custom-module-builder' ) }</p>
		</fieldset>
	);
}
