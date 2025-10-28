# -*- coding: utf-8 -*-
# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import _, models, modules


class ResUsers(models.Model):
    _inherit = 'res.users'

    def _get_activity_groups(self):
        """Override to split the single 'project.task' activity group.

        This method intercepts all task-related activities and divides them
        into two distinct groups for the systray:
        - **To-Do**: Tasks not linked to a project (`project_id` is False).
        - **Task**: Tasks linked to a project (`project_id` is True).
        """
        activity_groups = super()._get_activity_groups()
        # 1. removing project.task activity group
        to_remove = next((g for g in activity_groups if g.get('model') == 'project.task'), None)
        if not to_remove:
            return activity_groups

        activity_groups.remove(to_remove)

        # 2. Re-fetch only project.task activities
        search_limit = int(self.env['ir.config_parameter'].sudo().get_param('mail.activity.systray.limit', 1000))
        project_task_activities = self.env["mail.activity"].search(
            [
                ("user_id", "=", self.env.uid),
                ("res_model", "=", "project.task"),
            ],
            order='id desc', limit=search_limit,
        )

        # 3. Split activities based on the related record's type
        task_ids = project_task_activities.mapped('res_id')
        tasks = self.env['project.task'].browse(task_ids)
        is_todo_map = {task.id: not task.project_id for task in tasks}
        todo_activities = project_task_activities.filtered(
            lambda a: a.res_id in is_todo_map and is_todo_map[a.res_id]
        )
        task_activities = project_task_activities.filtered(
            lambda a: a.res_id in is_todo_map and not is_todo_map[a.res_id]
        )

        # 4. Process ToDo activities
        todo_group = super()._divide_activities_in_groups(activities=todo_activities)
        todo_group = todo_group.get('project.task', {})
        if todo_group:
            todo_group.update({
                'name': _('To-Do'),
                'icon': modules.module.get_module_icon('project_todo'),
                'is_todo': True,
                'domain': [("active", "in", [True, False]), ("project_id", "=", False)],
            })
            activity_groups.append(todo_group)

        # 5. Process Task activities
        task_group = super()._divide_activities_in_groups(activities=task_activities)
        task_group = task_group.get('project.task', {})
        if task_group:
            task_group.update({
                'is_todo': False,
                'domain': [("active", "in", [True, False]), ("project_id", "!=", False)],
            })
            activity_groups.append(task_group)

        return activity_groups
