import json
import traceback

def onHTTPRequest(webServerDAT, request, response):
    response['statusCode'] = 200
    response['statusReason'] = 'OK'
    response['data'] = 'TouchDesigner MCP Bridge Active'
    return response

def onWebSocketOpen(webServerDAT, client, uri):
    print(f"[MCP Bridge] Client connected: {client}")
    return

def onWebSocketClose(webServerDAT, client):
    print(f"[MCP Bridge] Client disconnected: {client}")
    return

def onWebSocketReceiveText(webServerDAT, client, data):
    try:
        cmd = json.loads(data)
        action = cmd.get("action", "")
        result = dispatch(action, cmd)
        webServerDAT.webSocketSendText(client, json.dumps(result))
    except Exception as e:
        error_msg = json.dumps({
            "error": str(e),
            "traceback": traceback.format_exc()
        })
        webServerDAT.webSocketSendText(client, error_msg)

def onWebSocketReceiveBinary(webServerDAT, client, data):
    return

def onWebSocketReceivePing(webServerDAT, client, data):
    webServerDAT.webSocketSendPong(client, data=data)
    return

def dispatch(action, cmd):
    handlers = {
        "get_info": handle_get_info,
        "set_parameter": handle_set_parameter,
        "get_parameter": handle_get_parameter,
        "run_script": handle_run_script,
        "create_op": handle_create_op,
        "connect": handle_connect,
        "delete_op": handle_delete_op,
        "list_children": handle_list_children,
    }
    handler = handlers.get(action)
    if not handler:
        return {"error": f"Unknown action: {action}"}
    return handler(cmd)

def handle_get_info(cmd):
    children = root.findChildren(depth=1)
    return {
        "fps": project.cookRate,
        "realFps": round(me.time.rate, 1),
        "frame": absTime.frame,
        "timecode": str(absTime),
        "operators": [
            {"path": o.path, "type": o.OPType, "family": o.family}
            for o in children
        ],
        "status": "connected"
    }

def handle_set_parameter(cmd):
    path = cmd["path"]
    param = cmd["param"]
    value = cmd["value"]
    target = op(path)
    if target is None:
        return {"error": f"Operator not found: {path}"}
    if not hasattr(target.par, param):
        return {"error": f"Parameter '{param}' not found on {path}"}
    setattr(target.par, param, value)
    return {"success": True, "path": path, "param": param, "value": value}

def handle_get_parameter(cmd):
    path = cmd["path"]
    param = cmd["param"]
    target = op(path)
    if target is None:
        return {"error": f"Operator not found: {path}"}
    if not hasattr(target.par, param):
        return {"error": f"Parameter '{param}' not found on {path}"}
    val = getattr(target.par, param).eval()
    return {"path": path, "param": param, "value": val}

def handle_run_script(cmd):
    code = cmd["code"]
    import io
    import sys
    old_stdout = sys.stdout
    sys.stdout = buffer = io.StringIO()
    try:
        exec(code, {"op": op, "root": root, "project": project, "absTime": absTime, "me": me})
        output = buffer.getvalue()
        return {"success": True, "output": output if output else "(no output)"}
    except Exception as e:
        return {"success": False, "error": str(e), "traceback": traceback.format_exc()}
    finally:
        sys.stdout = old_stdout

def handle_create_op(cmd):
    parent_path = cmd["parent"]
    op_type = cmd["type"]
    name = cmd.get("name")
    parent = op(parent_path)
    if parent is None:
        return {"error": f"Parent not found: {parent_path}"}
    new_op = parent.create(eval(op_type), name or "")
    return {"success": True, "path": new_op.path, "name": new_op.name, "type": op_type}

def handle_connect(cmd):
    from_path = cmd["from"]
    to_path = cmd["to"]
    from_index = cmd.get("fromIndex", 0)
    to_index = cmd.get("toIndex", 0)
    src = op(from_path)
    dst = op(to_path)
    if src is None:
        return {"error": f"Source not found: {from_path}"}
    if dst is None:
        return {"error": f"Destination not found: {to_path}"}
    dst.inputConnectors[to_index].connect(src.outputConnectors[from_index])
    return {"success": True, "from": from_path, "to": to_path}

def handle_delete_op(cmd):
    path = cmd["path"]
    target = op(path)
    if target is None:
        return {"error": f"Operator not found: {path}"}
    target.destroy()
    return {"success": True, "deleted": path}

def handle_list_children(cmd):
    path = cmd["path"]
    depth = cmd.get("depth", 1)
    target = op(path)
    if target is None:
        return {"error": f"Operator not found: {path}"}
    children = target.findChildren(depth=depth)
    return {
        "path": path,
        "children": [
            {"path": c.path, "name": c.name, "type": c.OPType, "family": c.family}
            for c in children
        ]
    }
