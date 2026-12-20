export type TwoStringsCompositionPrefix
  = | 'm'
    | 'p'

export type TwoStringsCompositionSuffix
  = | 'r'
    | 'b'
    | 'l'
    | 't'
    | 'a'
    | 'x'
    | 'y'

/** Some words can compose with two strings to become a complete unocss rule such as ha, mr, mb */
export type TwoStringsComposition = `${TwoStringsCompositionPrefix}${TwoStringsCompositionSuffix}` | 'ha' | 'wa'

/** Some words can be a complete unocss rule by itself */
export type SpecialSingleWord
  = | 'container'
    | 'flex'
    | 'block'
    | 'inline'
    | 'table'
    | 'isolate'
    | 'absolute'
    | 'relative'
    | 'fixed'
    | 'sticky'
    | 'static'
    | 'visible'
    | 'invisible'
    | 'grow'
    | 'shrink'
    | 'antialiased'
    | 'italic'
    | 'ordinal'
    | 'overline'
    | 'underline'
    | 'uppercase'
    | 'lowercase'
    | 'capitalize'
    | 'truncate'
    | 'border'
    | 'rounded'
    | 'outline'
    | 'ring'
    | 'shadow'
    | 'blur'
    | 'grayscale'
    | 'invert'
    | 'sepia'
    | 'transition'
    | 'resize'
    | 'transform'
    | 'filter'

export type PseudoPrefix
  = | 'active'
    | 'before'
    | 'after'
    | 'dark'
    | 'light'
    | 'first'
    | 'last'
    | 'focus'
    | 'hover'
    | 'link'
    | 'print'
    | 'root'
    | 'sm'
    | 'md'
    | 'lg'
    | 'xl'
    | '2xl'
    | 'enabled'
    | 'disabled'
    | 'all'
    | 'children'

/** Some words can be used to separate utilities, such as font="mono light", text="sm white" */
export type SeparateEnabled
  = | 'align'
    | 'animate'
    | 'backdrop'
    | 'bg'
    | 'blend'
    | 'border'
    | 'box'
    | 'container'
    | 'content'
    | 'cursor'
    | 'display'
    | 'divide'
    | 'filter'
    | 'flex'
    | 'font'
    | 'fw'
    | 'gap'
    | 'gradient'
    | 'grid'
    | 'h'
    | 'icon'
    | 'items'
    | 'justify'
    | 'list'
    | 'm'
    | 'op'
    | 'opacity'
    | 'order'
    | 'outline'
    | 'overflow'
    | 'p'
    | 'place'
    | 'pos'
    | 'position'
    | 'ring'
    | 'select'
    | 'shadow'
    | 'size'
    | 'space'
    | 'table'
    | 'text'
    | 'transform'
    | 'transition'
    | 'underline'
    | 'w'
    | 'z'
    | PseudoPrefix

export type LengthUnit
  = | 'px'
    | 'rem'
    | 'em'
    | 'ex'
    | 'ch'
    | 'vw'
    | 'vh'
    | 'vmin'
    | 'vmax'
    | '%'
    | 'pt'
    | 'pc'
    | 'in'
    | 'cm'
    | 'mm'
    | 'q'
    | 's'
    | 'ms'
    | 'deg'

export type BasicAttributes = SpecialSingleWord | TwoStringsComposition | SeparateEnabled

export type AttributifyNames<Prefix extends string = ''>
  = | `${Prefix}${BasicAttributes}`
    | `${Prefix}${PseudoPrefix}:${BasicAttributes}`

/**
 * Extended attributify names for projects that need numeric attributify attributes
 * (such as `p1`, `op30`, `fw20`, and `m10px`). Keep this opt-in to avoid expensive
 * JSX type checking for all users.
 */
export type AttributifyNamesWithNumericValues<Prefix extends string = ''>
  = | AttributifyNames<Prefix>
    | `${Prefix}${BasicAttributes}${number}`
    | `${Prefix}${BasicAttributes}${number}${LengthUnit}`

export interface AttributifyAttributes extends Partial<Record<AttributifyNames, string | boolean>> {}

export type AttributifyAttributesWithNumericValues<Prefix extends string = ''>
  = Partial<Record<AttributifyNamesWithNumericValues<Prefix>, string | boolean>>
