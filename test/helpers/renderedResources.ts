import { renderHead, type HeadItems } from '../../src/main'

type ResourceType = 'style' | 'script'

export function getInlineContent(items: HeadItems | HeadItems[]) {
	const inline: { type: ResourceType; content: string }[] = []
	renderHead(items, undefined, {
		addInline: (type, content) => inline.push({ type, content }),
		addSource() {},
		setBase() {}
	})
	return inline
}

export function getExternalResources(items: HeadItems | HeadItems[]) {
	const resources: { type: ResourceType; url: string }[] = []
	renderHead(items, undefined, {
		addSource: (type, url) => resources.push({ type, url }),
		addInline() {},
		setBase() {}
	})
	return resources
}
