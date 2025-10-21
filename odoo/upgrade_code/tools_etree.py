from __future__ import annotations

import logging
import re
from typing import Callable
from lxml import etree

FLAGS = re.X | re.DOTALL | re.IGNORECASE | re.MULTILINE

NODE_REG = re.compile(r"""
    <(?P<tag_name>[\w:-]+)
    (?P<attributes>(?:(?P<space>\s+)(?P<attribute>[\w:-]+(?:\.f|\.translate)?=\s*(["']).*?\5))*)
    (?P<final_space>\s*)
    \/?
    >
""", flags=FLAGS)
ATTRIBUTES_SPACE_REG = re.compile(r"""
    (?P<space>\s+)
    (?P<attribute>[\w:.-]+(?:\.f|\.translate)?)
    =
    (?P<quote>["'])(?P<value>.*?)(?P=quote)
""", flags=FLAGS)
INDENT_REG = re.compile(r"(?P<space>\n\s+)$", flags=FLAGS)
INDENT_TEXT_REG = re.compile(r"(?P<space>\n\s+)(.*)")
ESCAPE_KEY = "\u2007"
ESCAPE_REG = re.compile(r'[<>"]', flags=FLAGS)
UNESCAPE_REG = re.compile(rf'{ESCAPE_KEY}(&lt;|&gt;|&quot;)?', flags=FLAGS)

log = logging.getLogger(__name__)

def update_etree(origin: str, callback: Callable[[etree._ElementTree]]=lambda root: None) -> str:
    """
    Maintain indentation in code including between attributes and in attribute
    values.

    To escape/unescape the ", < and > in value and keep the original formatting,
    the feature use an unsecable space (\u2007). Normally these elements should
    have been escaped (or use ')

    You can use the attributes __need_dedent__="4" to dedent 4 spaces in the
    node
    """
    encode, template = origin.split('\n',1) if origin.startswith('<?xml') else (None, origin)
    start_space = template.split('<', 1)[0]
    end_space = template.rsplit('>', 1)[-1]

    # Etree removes \n and escape > and < in attribute values
    # So you must escape it.

    template = ATTRIBUTES_SPACE_REG.sub(_escape_newlines_in_attr, template)

    # etree does not preserve spaces between attributes
    # So you have to parse the document, associate the etree elements with the
    # spaces and reapply them after the tostring

    structure = iter([
        (
            match.group('tag_name'),
            {   attr: (space, quote, value)
                for space, attr, quote, value in ATTRIBUTES_SPACE_REG.findall(match.group('attributes'))},
            match.group('final_space'),
        )
        for match in NODE_REG.finditer(template)
    ])

    arch = {}
    root = etree.fromstring(template)
    ref_template = etree.tostring(root, encoding='unicode')
    for el in root.iter(tag=etree.Element):
        tag_name = etree.QName(el.tag).localname if el.nsmap else el.tag
        while ref := next(structure, None):
            if ref[0] == tag_name or ref[0].endswith(f':{tag_name}'):
                arch[el] = ref
                break
        else:
            break

    # apply changes
    callback(root)

    if ref_template == etree.tostring(root, encoding='unicode'):
        return origin

    _dedent_node(root)

    # re-insert spaces between attributes

    new_structure = iter([
        (
            etree.QName(el.tag).localname if el.nsmap else el.tag,
            _get_attribute_spaces(arch, el, need_dedent := int(el.attrib.pop('__need_dedent_attributes__', 0))),
            _get_dedent_space(arch.get(el, (None, {}, ''))[2], need_dedent)
        )
        for el in root.iter(tag=etree.Element)
    ])

    new_template = etree.tostring(root, encoding='unicode')

    # unescape \n in attribute values
    indented_template = ATTRIBUTES_SPACE_REG.sub(_un_escape_newlines_in_attr, new_template)

    for match in NODE_REG.finditer(indented_template):
        tag_name = match.group('tag_name')
        while ref := next(new_structure, None):
            if ref[0] == tag_name or tag_name.endswith(f':{ref[0]}'):
                break
        else:
            break
        if not ref or not (ref[1] or ref[2]):
            continue

        node_xml = match.group(0)
        new_node_xml = node_xml
        if ref[1]:
            ref_attributes = match.group('attributes')
            new_attributes = ATTRIBUTES_SPACE_REG.sub(lambda m: _format_attributes(m, ref[1]), ref_attributes)
            new_node_xml = new_node_xml.replace(ref_attributes, new_attributes)
        if ref[2]:
            if new_node_xml[-2] != '/':
                new_node_xml = (new_node_xml[0:-1] + ref[2] + '>')
            else:
                new_node_xml = (new_node_xml[0:-2] + ref[2] + '/>')
        indented_template = indented_template.replace(node_xml, new_node_xml, 1)

    # test if indent does not fail
    try:
        etree.fromstring(indented_template)
    except:
        log.warning(f'Wrong template conversion:\n{indented_template}')
        return origin

    result = f'{start_space}{indented_template}{end_space}'
    return f'{encode}\n{result}' if encode else result

def get_indentation(node: etree._ElementTree) -> str:
    """ return the current xml node indentation
    """
    if (prev := node.getprevious()) is not None:
        match = INDENT_REG.search(prev.tail or '')
    else:
        match = INDENT_REG.search(node.getparent().text or '')
    return '\n' + (match and match.group(0).split('\n').pop() or '')

def _escape_newlines_in_attr(match):
    space = match.group('space')
    attribute = match.group('attribute')
    quote = match.group('quote')
    value = match.group('value')
    escaped_value = ESCAPE_REG.sub(rf'{ESCAPE_KEY}\g<0>', value)
    escaped_value = escaped_value.replace('\n', ESCAPE_KEY)
    return f"{space}{attribute}={quote}{escaped_value}{quote}"

def _un_escape_newlines_in_attr(match):
    space = match.group('space')
    attribute = match.group('attribute')
    quote = match.group('quote')
    value = match.group('value')

    whole = match.group(0)
    if ESCAPE_KEY not in value and '"' not in value:
        return whole

    def unescape(match):
        char = match.group(1)
        if char == '&lt;':
            char = '<'
        elif char == '&gt;':
            char = '>'
        elif char == '&quot;':
            char = '"'
        else:
            char = '\n'
        return char
    unescaped_value = UNESCAPE_REG.sub(unescape, value)

    if '"' in unescaped_value:
        quote = "'"

    return f"{space}{attribute}={quote}{unescaped_value}{quote}"

def _get_dedent_space(space, need_dedent):
    return space[0:-int(need_dedent)] if need_dedent and INDENT_REG.search(space) and len(space) > int(need_dedent) else space

def _get_declared_namespaces(element):
    """Return the newest declared namespaces"""
    current_nsmap = element.nsmap
    if not current_nsmap:
        return {}
    parent = element.getparent()
    if parent is not None:
        parent_nsmap = parent.nsmap
    else:
        parent_nsmap = {}
    newly_declared = {}
    for prefix, uri in current_nsmap.items():
        if prefix not in parent_nsmap or parent_nsmap.get(prefix) != uri:
            newly_declared[f'xmlns:{prefix}'] = uri
    return newly_declared

def _get_attribute_spaces(arch, el, need_dedent):
    attrib = dict(_get_declared_namespaces(el), **el.attrib)
    if len(attrib) <= 1:
        return  {}
    spaces = [arch.get(el, (None, {}, ' '))[1].get(attr, (None, '"', None))[0] for attr in attrib]
    nb_space = max([0] + [len(s) for s in spaces if s is not None])  # auto indent new attribute from other attributes
    has_new_attr = any(v is None for v in spaces)
    has_old_attr = any(v is not None for v in spaces)
    if has_new_attr and (has_old_attr and nb_space > 3 or len(attrib) > 3):
        if nb_space < 4:  # auto indent new attribute from closed char '>' indentation
            tag_tail_space = arch.get(el, (None, {}, ' '))[2]
            nb_space = max([len(tag_tail_space), nb_space])
        if nb_space < 4:  # auto indent new attribute from the indentation node
            tag_indent_space = get_indentation(el)
            nb_space = max(nb_space, len(tag_indent_space) + 4)
    indent =  ('\n' + ' '*(nb_space - 1)) if has_new_attr and nb_space > 2 else ' '
    attributes = {}
    for attr in attrib:
        space, quote, value = arch.get(el, (None, {}, ' '))[1].get(attr, (None, '"', None))
        attributes[attr] = (_get_dedent_space(space, need_dedent) if space else indent, quote, value)
    return attributes

def _format_attributes(match, ref_attributes):
    space = match.group('space')
    attribute = match.group('attribute')
    quote = match.group('quote')
    value = match.group('value')
    (ref_space, ref_quote, _ref_value) = ref_attributes.get(attribute, (None, '"', None))
    if ref_quote:
        quote = ref_quote
    if '"' in value:
        quote = "'"
    return f"{ref_space or space}{attribute}={quote}{value}{quote}"

def _dedent_node(root):
    for to_dedent in root.xpath('//*[@__need_dedent__]'):
        need_dedent = int(to_dedent.attrib.pop('__need_dedent__'))
        for el in to_dedent.iter():
            if el.tag is not etree.Comment:
                el.attrib['__need_dedent_attributes__'] = str(need_dedent)

            if el == to_dedent:
                continue

            if len(get_indentation(el)) > need_dedent:
                if (prev := el.getprevious()) is not None:
                    prev.tail = prev.tail[0:-need_dedent]
                elif el.getparent().text:
                    el.getparent().text = el.getparent().text[0:-need_dedent]

            # dedent text in node
            match = INDENT_TEXT_REG.findall(el.text or '')
            if any(text and len(space) > need_dedent for space, text in match):
                el.text = ''.join([
                    f'{space[0:-need_dedent] if len(space) > need_dedent else space}{text}'
                    for space, text in match
                ])
            # dedent text tails
            match = INDENT_TEXT_REG.findall(el.tail or '')
            if any(text and len(space) > need_dedent for space, text in match) or el.getnext() is None:
                el.tail = ''.join([
                    f'{space[0:-need_dedent] if len(space) > need_dedent else space}{text}'
                    for space, text in match
                ])
