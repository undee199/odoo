from __future__ import annotations

import logging
import re
import typing
from lxml import etree

from odoo.upgrade_code.tools_etree import get_indentation, update_etree

if typing.TYPE_CHECKING:
    from odoo.cli.upgrade_code import FileManager

AUTO_CLOSE_T = re.compile(r"(<t [^>]*[^/>])>\s*</t>", flags=re.MULTILINE)
XPATH_TCALL_REG = re.compile(r'\[@t-call=[^\]]+\]$')

log = logging.getLogger(__name__)

def upgrade(file_manager: FileManager):
    files = [file for file in file_manager if file.path.suffix == '.xml' and '/static/' not in str(file.path)]
    if not files:
        return

    def detach_node_tail(node):
        if (prev := node.getprevious()) is not None:
            prev.tail = (prev.tail or '').rstrip() + (node.tail or '')
        else:
            parent = node.getparent()
            parent.text = (parent.text or '').rstrip() + (node.tail or '')

    def move_tset_before_tcall(tset, tcall):
        parent = tcall.getparent()
        previous_indent = get_indentation(tset)
        indent = get_indentation(tcall)

        detach_node_tail(tset)
        tset.tail = indent

        tset.set('__need_dedent__', str(len(previous_indent) - len(indent)))

        parent.insert(parent.index(tcall), tset)

    def remove_tset_add_attribute(tset, tcall):
        detach_node_tail(tset)

        if 't-value' in tset.attrib:
            value = tset.get('t-value')
            if value.startswith("'") and value.endswith("'") and "{" not in value and "'" not in value[1:-1]:
                tcall.set(f"{tset.get('t-set')}.f", value[1:-1])
            else:
                tcall.set(tset.get('t-set'), value)
        elif 't-valuef' in tset.attrib:
            tcall.set(f"{tset.get('t-set')}.f", tset.get('t-valuef'))
        else:
            tcall.set(f"{tset.get('t-set')}.translate", (tset.text or '').strip())

        tcall.remove(tset)

    def will_move_tset(tset, tcall):
        key = tset.get('t-set')
        REG = re.compile(rf'\b{key}\b')
        return len(tset) > 0 or any(
            REG.search(value)
            for el in tcall.iter(tag=etree.Element)
            if el != tset
            for attr, value in el.attrib.items()
            if attr in ('t-if', 't-elif', 't-value', 't-valuef', 't-field', 't-out', 't-call')
        )

    def remove_tset_add_inherit_attribute(tset, container):
        attribute = etree.Element('attribute')
        if len(container):
            container[-1].tail = container.text  # indent
        container.append(attribute)

        if 't-value' in tset.attrib:
            value = tset.get('t-value')
            if value.startswith("'") and value.endswith("'") and "{" not in value and "'" not in value[1:-1]:
                attribute.attrib['name'] = f"{tset.get('t-set')}.f"
                attribute.text = value[1:-1]
            else:
                attribute.attrib['name'] = tset.get('t-set')
                attribute.text = value
        elif 't-valuef' in tset.attrib:
            attribute.attrib['name'] = f"{tset.get('t-set')}.f"
            attribute.text = tset.get('t-valuef')
        else:
            attribute.attrib['name'] = f"{tset.get('t-set')}.translate"
            attribute.text = (tset.text or '').strip()

        if tset.getparent() is not None:
            tset.getparent().remove(tset)

    def change(root: etree._ElementTree):
        for tcall in root.xpath('//t[@t-call]'):
            if any(not att.startswith('t-') for att in tcall.attrib):
                continue

            for tset in tcall.xpath('*[@t-set]'):
                t_set_key = tset.get('t-set')
                REG = re.compile(rf'\b{t_set_key}\b')
                if will_move_tset(tset, tcall):
                    move_tset_before_tcall(tset, tcall)
                    tcall.set(tset.get('t-set'), tset.get('t-set'))
                else:
                    remove_tset_add_attribute(tset, tcall)

        # idem potent
        for tcall in root.xpath('//t[@t-call]'):
            if not any(not att.startswith('t-') for att in tcall.attrib) and tcall.xpath('*[@t-set]'):
                tcall.set('true', 'True')

        # inherit t-call
        inherit_tcalls = (
            root.xpath('//t[@t-call][@position="inside"]') +
            [
                tcall for tcall in root.xpath('//xpath[contains(@expr, "@t-call")][@position="inside"]')
                if XPATH_TCALL_REG.search(tcall.get('expr'))
            ]
        )
        for tcall in inherit_tcalls:
            parent = tcall.getparent()
            index = parent.index(tcall)
            indent = get_indentation(tcall)
            before = None
            attributes = None
            for tset in tcall.xpath('*[@t-set]'):
                detach_node_tail(tset)

                t_set_key = tset.get('t-set')
                if will_move_tset(tset, tcall):
                    if before is None:
                        before = etree.Element(tcall.tag, tcall.attrib)
                        before.attrib['position'] = 'before'
                        before.text = indent + ' '*4
                        before.tail = indent
                        parent.insert(index, before)

                    before.append(tset)
                    tset = etree.Element('t', {'t-set': t_set_key, 't-value': t_set_key})

                if attributes is None:
                    attributes = etree.Element(tcall.tag, tcall.attrib)
                    attributes.attrib['position'] = 'attributes'
                    attributes.text = indent + ' '*4
                    attributes.tail = indent
                    parent.insert(index, attributes)
                remove_tset_add_inherit_attribute(tset, attributes)

            if before is not None:
                before[-1].tail = indent
            if attributes is not None:
                attributes[-1].tail = indent

            if not len(tcall):
                detach_node_tail(tcall)
                parent.remove(tcall)

    for fileno, file in enumerate(files, start=1):
        content = file.content
        if 't-call=' in content and 't-set=' in content:
            content = update_etree(content, change)
            content = AUTO_CLOSE_T.sub(r"\g<1>/>", content)
            file.content = content

        file_manager.print_progress(fileno, len(files))
